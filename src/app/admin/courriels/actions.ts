"use server";

import { refresh } from "next/cache";
import { adminCourant } from "@/lib/admin";
import { synchroniserCourriels } from "@/lib/courriels";
import { db } from "@/lib/db";
import { deconnecter, pieceJointe, type Piece } from "@/lib/gmail";
import { importerDepot } from "@/lib/import-documents";
import { STATUT_DEMANDE } from "@/lib/statuts";
import type { Etat } from "@/app/admin/actions";

async function exiger() {
  if (!(await adminCourant())) throw new Error("Non autorisé");
}

export async function synchroniserMaintenant(): Promise<Etat> {
  try {
    await exiger();
    const { nouveaux, retroFini } = await synchroniserCourriels(() => {}, 8);
    refresh();
    return { ok: `${nouveaux} courriel(s) copié(s)${retroFini ? "." : " ; l'historique continue de se copier tout seul (100 messages toutes les 2 minutes, plus vite en cliquant à nouveau)."}` };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}

/** Marque toute la conversation comme traitée (ou la remet à traiter). */
export async function basculerTraite(_e: Etat, f: FormData): Promise<Etat> {
  try {
    await exiger();
    const threadId = String(f.get("threadId") ?? "");
    if (!threadId) throw new Error("Conversation inconnue");
    const entrants = await db.courriel.findMany({ where: { threadId, sortant: false }, select: { traite: true } });
    const toutTraite = entrants.length > 0 && entrants.every((c) => c.traite);
    await db.courriel.updateMany({ where: { threadId, sortant: false }, data: { traite: !toutTraite, traiteLe: toutTraite ? null : new Date() } });
    refresh();
    return { ok: toutTraite ? "Conversation remise à traiter." : "Conversation marquée comme traitée." };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}

export async function deconnecterGmail(): Promise<Etat> {
  try {
    await exiger();
    await deconnecter();
    refresh();
    return { ok: "Gmail déconnecté ; l'accès a été révoqué chez Google. Les courriels déjà copiés restent dans la plateforme." };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}

async function agir(f: () => Promise<string>): Promise<Etat> {
  try {
    await exiger();
    const ok = await f();
    refresh();
    return { ok };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}

/** Rattache toute la conversation à une commune (code INSEE ou nom) et à sa demande la plus récente. */
export async function rattacherCommune(_e: Etat, f: FormData): Promise<Etat> {
  return agir(async () => {
    const threadId = String(f.get("threadId") ?? "");
    const saisie = String(f.get("commune") ?? "").trim();
    if (!threadId || !saisie) throw new Error("Indiquez une commune (code INSEE ou nom).");
    const trouvees = await db.commune.findMany({
      where: /^\d[0-9AB]\d{3}$/.test(saisie) ? { code: saisie } : { nom: { equals: saisie, mode: "insensitive" } },
      select: { code: true, nom: true, departementCode: true },
      take: 5,
    });
    if (trouvees.length === 0) throw new Error(`Aucune commune « ${saisie} ». Saisissez le code INSEE ou le nom exact.`);
    if (trouvees.length > 1) throw new Error(`Plusieurs communes portent ce nom (${trouvees.map((c) => `${c.nom} ${c.code}`).join(", ")}) : saisissez le code INSEE.`);
    const c = trouvees[0];
    const demande = await db.demande.findFirst({ where: { communeCode: c.code }, orderBy: { annee: "desc" }, select: { id: true } });
    await db.courriel.updateMany({ where: { threadId }, data: { communeCode: c.code, demandeId: demande?.id ?? null, plateforme: true } });
    return `Conversation rattachée à ${c.nom}${demande ? " et à sa demande CRPA" : " (cette commune n'a pas encore de demande)"}.`;
  });
}

/** Détache la conversation de sa commune (erreur de rattachement). */
export async function detacherCommune(_e: Etat, f: FormData): Promise<Etat> {
  return agir(async () => {
    const threadId = String(f.get("threadId") ?? "");
    await db.courriel.updateMany({ where: { threadId }, data: { communeCode: null, demandeId: null } });
    return "Conversation détachée.";
  });
}

/** Change le statut de la demande liée (réponse partielle, satisfaite, refus…). */
export async function changerStatutDemande(_e: Etat, f: FormData): Promise<Etat> {
  return agir(async () => {
    const id = String(f.get("demandeId") ?? "");
    const statut = String(f.get("statut") ?? "");
    if (!(statut in STATUT_DEMANDE) || statut === "BROUILLON") throw new Error("Statut invalide.");
    const d = await db.demande.findUniqueOrThrow({ where: { id }, select: { reponseLe: true, envoyeeLe: true } });
    const reponse = ["REPONSE_PARTIELLE", "SATISFAITE", "REFUS_EXPRES"].includes(statut) && !d.reponseLe;
    await db.demande.update({
      where: { id },
      data: { statut: statut as keyof typeof STATUT_DEMANDE, ...(reponse ? { reponseLe: new Date() } : {}), ...(statut === "ABANDONNEE" ? { clotureLe: new Date() } : {}) },
    });
    return `Statut de la demande : ${STATUT_DEMANDE[statut as keyof typeof STATUT_DEMANDE].libelle}.`;
  });
}

/** Ajoute au journal de la demande les messages de la conversation qui n'y sont pas encore. */
export async function journaliserConversation(_e: Etat, f: FormData): Promise<Etat> {
  return agir(async () => {
    const threadId = String(f.get("threadId") ?? "");
    const messages = await db.courriel.findMany({ where: { threadId, demandeId: { not: null } }, orderBy: { date: "asc" } });
    let n = 0;
    for (const m of messages) {
      const cle = `gmail:${m.gmailId}`;
      if (await db.message.findUnique({ where: { messageIdEmail: cle }, select: { id: true } })) continue;
      await db.message.create({
        data: { demandeId: m.demandeId!, sens: m.sortant ? "SORTANT" : "ENTRANT", de: m.de.slice(0, 200), a: m.a.slice(0, 200), sujet: m.sujet.slice(0, 300), corps: m.corps.slice(0, 20000), date: m.date, messageIdEmail: cle },
      });
      n++;
    }
    return n ? `${n} message(s) ajouté(s) au journal de la demande.` : "Tout est déjà dans le journal.";
  });
}

const DECORATION = /^(image|outlook-|logo|signature|~wrd|att)[\w-]*\.(png|jpe?g|gif)$/i;

/** Importe les pièces jointes d'un message comme documents reçus de la commune (à vérifier avant publication). */
export async function importerPieces(_e: Etat, f: FormData): Promise<Etat> {
  return agir(async () => {
    const id = String(f.get("courrielId") ?? "");
    const c = await db.courriel.findUniqueOrThrow({ where: { id } });
    if (!c.communeCode) throw new Error("Rattachez d'abord la conversation à une commune.");
    const pieces = (c.pieces as Piece[]).filter((p) => !(DECORATION.test(p.nom) && p.taille < 60_000));
    if (pieces.length === 0) throw new Error("Aucune pièce jointe utile dans ce message.");
    const cle = `gmail:${c.gmailId}`;
    const message = await db.message.findUnique({ where: { messageIdEmail: cle }, select: { id: true } });
    const lot = `courriel-${c.date.toISOString().slice(0, 10)}`;
    let importes = 0, doublons = 0;
    const erreurs: string[] = [];
    for (const p of pieces) {
      const data = await pieceJointe(c.gmailId, p.id);
      for (const r of await importerDepot({ communeCode: c.communeCode, lot }, p.nom, data)) {
        if (r.statut === "importe" && r.documentId) {
          importes++;
          await db.document.update({ where: { id: r.documentId }, data: { demandeId: c.demandeId, messageId: message?.id ?? null } });
        } else if (r.statut === "doublon") doublons++;
        else erreurs.push(`${r.fichier} : ${r.message ?? r.statut}`);
      }
    }
    return `${importes} document(s) importé(s) (à vérifier avant publication)${doublons ? `, ${doublons} déjà connu(s)` : ""}${erreurs.length ? `. Ignorés : ${erreurs.join(" ; ")}` : ""}.`;
  });
}
