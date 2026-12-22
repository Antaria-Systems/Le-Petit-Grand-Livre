"use server";

import { refresh } from "next/cache";
import { adminCourant } from "@/lib/admin";
import { synchroniserCourriels } from "@/lib/courriels";
import { db } from "@/lib/db";
import { deconnecter } from "@/lib/gmail";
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
