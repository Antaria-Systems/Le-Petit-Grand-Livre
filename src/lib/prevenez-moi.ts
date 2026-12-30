/**
 * Alerte « prévenez-moi quand mon département sera couvert » (pas une newsletter : un seul message).
 *  - inscription publique, puis confirmation par un lien reçu par courriel (consentement) ;
 *  - l'annonce est déclenchée depuis l'admin ; l'adresse est supprimée dès qu'elle a été envoyée ;
 *  - désinscription par le lien du courriel ; purge automatique des adresses non confirmées (7 jours)
 *    et de celles qui attendent depuis plus de 24 mois.
 * L'application n'a pas accès au relais SMTP : les courriels partent du worker « envois ».
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import { site } from "./config";
import { expediteur, transporteur } from "./mail";
import { createId } from "./id";
import { deDepartement } from "./lieux";

export const CONFIRMATION_JOURS = 7;
export const CONSERVATION_MOIS = 24;
const MAX_PAR_ADRESSE = 5;
const MAX_INSCRIPTIONS_PAR_HEURE = 60;
const MAX_CONFIRMATIONS_PAR_HEURE = 40;

const emailSchema = z.string().trim().toLowerCase().max(254).email();
export const normaliserEmail = (valeur: string): string | null => {
  const r = emailSchema.safeParse(valeur);
  return r.success ? r.data : null;
};

export type ResultatInscription = { ok: true } | { ok: false; message: string };

/** Enregistre une demande d'alerte. La réponse est la même que l'adresse soit nouvelle ou déjà connue. */
export async function inscrire(emailBrut: string, departementCode: string): Promise<ResultatInscription> {
  const email = normaliserEmail(emailBrut);
  if (!email) return { ok: false, message: "Cette adresse électronique n'est pas valide." };
  const dep = await db.departement.findUnique({ where: { code: departementCode }, select: { code: true, actif: true } });
  if (!dep) return { ok: false, message: "Choisissez un département dans la liste." };
  if (dep.actif) return { ok: false, message: "Ce département est déjà couvert : vous pouvez le consulter directement." };

  const heure = new Date(Date.now() - 3_600_000);
  if ((await db.inscriptionDepartement.count({ where: { creeLe: { gt: heure } } })) >= MAX_INSCRIPTIONS_PAR_HEURE) {
    return { ok: false, message: "Beaucoup de demandes en ce moment : réessayez dans une heure." };
  }
  const existante = await db.inscriptionDepartement.findUnique({ where: { email_departementCode: { email, departementCode } } });
  if (existante) {
    // Déjà inscrit : rien de plus (et jamais plus d'un courriel de confirmation par 24 h).
    if (!existante.confirmeLe && existante.confirmationEnvoyeeLe && existante.confirmationEnvoyeeLe < new Date(Date.now() - 86_400_000)) {
      await db.inscriptionDepartement.update({ where: { id: existante.id }, data: { confirmationEnvoyeeLe: null } });
    }
    return { ok: true };
  }
  if ((await db.inscriptionDepartement.count({ where: { email } })) >= MAX_PAR_ADRESSE) {
    return { ok: false, message: `Une même adresse ne peut pas suivre plus de ${MAX_PAR_ADRESSE} départements.` };
  }
  await db.inscriptionDepartement.create({
    data: { id: createId(), email, departementCode, jeton: randomBytes(24).toString("base64url") },
  });
  return { ok: true };
}

/** Confirme l'inscription (lien reçu par courriel). */
export async function confirmer(jeton: string): Promise<{ departement: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return null;
  const ins = await db.inscriptionDepartement.findUnique({ where: { jeton }, include: { departement: { select: { nom: true } } } });
  if (!ins) return null;
  if (!ins.confirmeLe) await db.inscriptionDepartement.update({ where: { id: ins.id }, data: { confirmeLe: new Date() } });
  return { departement: ins.departement.nom };
}

/** Supprime l'inscription (lien de désinscription). */
export async function desinscrire(jeton: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return false;
  const r = await db.inscriptionDepartement.deleteMany({ where: { jeton } });
  return r.count > 0;
}

export async function infosJeton(jeton: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return null;
  return db.inscriptionDepartement.findUnique({ where: { jeton }, select: { confirmeLe: true, departement: { select: { nom: true } } } });
}

/* ───────────── Envois (worker « envois ») ───────────── */


/* ───────────── Gabarit HTML (couleurs du site : bleu registre, marge rouge) ───────────── */

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Gabarit = {
  titre: string;
  paragraphes: string[];
  bouton?: { libelle: string; url: string };
  encadre?: string;
  pied: string[];
};

/** Courriel HTML : tableaux et styles en ligne (seule mise en page fiable dans les messageries). */
function gabaritHtml(g: Gabarit): string {
  const police = "font-family:Arial,Helvetica,sans-serif";
  const p = (t: string) => `<p style="${police};font-size:16px;line-height:1.6;color:#3b4250;margin:0 0 16px">${t}</p>`;
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(g.titre)}</title></head>
<body style="margin:0;padding:0;background:#f4f6fb">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb"><tr><td align="center" style="padding:24px 12px">
 <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #dfe3ea;border-radius:8px;overflow:hidden">
  <tr><td style="background:#1b3d8f;padding:18px 28px">
   <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:12px;vertical-align:middle"><img src="${site.url}/apple-icon" width="40" height="40" alt="" style="display:block;border-radius:8px;border:0"></td>
    <td style="vertical-align:middle"><div style="${police};font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#c2cfeb;font-weight:bold">Le Petit Grand Livre</div>
     <div style="${police};font-size:14px;color:#ffffff">Les finances des communes, en clair</div></td>
   </tr></table>
  </td></tr>
  <tr><td style="background:#c62f3a;height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>
  <tr><td style="padding:32px 28px 8px">
   <h1 style="${police};font-size:24px;line-height:1.25;color:#161a22;margin:0 0 20px">${esc(g.titre)}</h1>
   ${g.paragraphes.map(p).join("\n   ")}
   ${
     g.bouton
       ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 12px"><tr><td style="background:#1b3d8f;border-radius:6px"><a href="${esc(g.bouton.url)}" style="${police};display:inline-block;padding:13px 24px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${esc(g.bouton.libelle)}</a></td></tr></table>
   <p style="${police};font-size:13px;line-height:1.5;color:#5b6475;margin:0 0 20px">Le bouton ne s'affiche pas&nbsp;? Copiez ce lien dans votre navigateur&nbsp;:<br><a href="${esc(g.bouton.url)}" style="color:#1b3d8f;word-break:break-all">${esc(g.bouton.url)}</a></p>`
       : ""
   }
   ${g.encadre ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:#f4f6fb;border-left:4px solid #1b3d8f;padding:14px 16px;${police};font-size:14px;line-height:1.55;color:#3b4250">${g.encadre}</td></tr></table>` : ""}
  </td></tr>
  <tr><td style="padding:16px 28px 26px;border-top:1px solid #dfe3ea">
   ${g.pied.map((t) => `<p style="${police};font-size:12px;line-height:1.55;color:#5b6475;margin:0 0 6px">${t}</p>`).join("\n   ")}
  </td></tr>
 </table>
</td></tr></table>
</body></html>`;
}

const lien = (chemin: string, jeton: string) => `${site.url}${chemin}?jeton=${encodeURIComponent(jeton)}`;
const reponse = () => site.asso.email || undefined;

async function courrielConfirmation(a: { email: string; jeton: string; departement: { nom: string } }) {
  const dep = deDepartement(a.departement.nom);
  const confirmerUrl = lien("/prevenez-moi/confirmer", a.jeton);
  const annulerUrl = lien("/prevenez-moi/desinscription", a.jeton);
  const asso = esc(site.asso.nom);
  await transporteur().sendMail({
    from: expediteur(),
    to: a.email,
    replyTo: reponse(),
    subject: `Confirmez votre alerte : ${a.departement.nom}`,
    text: [
      "Bonjour,",
      "",
      `Vous avez demandé à être prévenu(e) quand les communes ${dep} seront disponibles sur Le Petit Grand Livre (${site.url}).`,
      "",
      "Pour confirmer, ouvrez ce lien puis cliquez sur le bouton :",
      confirmerUrl,
      "",
      "Ce sera notre seul message : une fois le département couvert, nous vous écrirons une fois, puis votre adresse sera supprimée. Ce n'est pas une lettre d'information et nous ne ferons aucun autre usage de votre adresse.",
      "",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message : sans confirmation, votre adresse est supprimée sous 7 jours.",
      "",
      `Pour annuler à tout moment : ${annulerUrl}`,
      "",
      `L'association ${site.asso.nom}`,
    ].join("\n"),
    html: gabaritHtml({
      titre: "Confirmez votre alerte",
      paragraphes: [
        "Bonjour,",
        `Vous avez demandé à être prévenu(e) quand les communes ${esc(dep)} seront disponibles sur <strong>Le Petit Grand Livre</strong>. Pour que ce soit bien vous, confirmez en un clic&nbsp;:`,
      ],
      bouton: { libelle: "Oui, me prévenir", url: confirmerUrl },
      encadre: "<strong>Un seul message.</strong> Quand le département sera couvert, nous vous écrirons une fois, puis votre adresse sera supprimée. Ce n'est pas une lettre d'information, et nous n'en ferons aucun autre usage.",
      pied: [
        "Vous n'êtes pas à l'origine de cette demande&nbsp;? Ignorez ce message&nbsp;: sans confirmation, votre adresse est supprimée sous 7&nbsp;jours.",
        `<a href="${esc(annulerUrl)}" style="color:#1b3d8f">Annuler mon alerte</a> · <a href="${esc(site.url)}/mentions-legales#alerte-departement" style="color:#1b3d8f">Données personnelles</a>`,
        `Association ${asso} · plateforme gratuite, sans publicité ni traceur.`,
      ],
    }),
  });
}

async function courrielAnnonce(a: { email: string; jeton: string; departement: { nom: string; code: string } }) {
  const dep = deDepartement(a.departement.nom);
  const url = `${site.url}/departements/${a.departement.code}`;
  await transporteur().sendMail({
    from: expediteur(),
    to: a.email,
    replyTo: reponse(),
    subject: `Les communes ${dep} sont maintenant sur Le Petit Grand Livre`,
    text: [
      "Bonjour,",
      "",
      `Vous aviez demandé à être prévenu(e) : les communes ${dep} sont maintenant disponibles sur Le Petit Grand Livre.`,
      "",
      url,
      "",
      "Vous y trouverez, commune par commune, les comptes publics (budget, dette, impôts locaux). Les documents que nous demandons aux mairies s'ajouteront au fil de leurs réponses, après vérification et masquage des données personnelles.",
      "",
      "C'est le seul message que nous vous envoyons : votre adresse est supprimée dès cet envoi, nous ne la conservons pas.",
      "",
      `L'association ${site.asso.nom}`,
    ].join("\n"),
    html: gabaritHtml({
      titre: `Les communes ${dep} sont en ligne`,
      paragraphes: [
        "Bonjour,",
        `Vous aviez demandé à être prévenu(e)&nbsp;: les communes ${esc(dep)} sont maintenant disponibles sur <strong>Le Petit Grand Livre</strong>.`,
        "Vous y trouverez, commune par commune, les comptes publics&nbsp;: budget, dette, impôts locaux. Les documents que nous demandons aux mairies s'ajouteront au fil de leurs réponses, après vérification et masquage des données personnelles.",
      ],
      bouton: { libelle: `Voir les communes ${dep}`, url },
      encadre: "C'est le <strong>seul message</strong> que nous vous envoyons&nbsp;: votre adresse est supprimée dès cet envoi, nous ne la conservons pas.",
      pied: [`Association ${esc(site.asso.nom)} · plateforme gratuite, sans publicité ni traceur.`, `<a href="${esc(site.url)}/mentions-legales#alerte-departement" style="color:#1b3d8f">Données personnelles</a>`],
    }),
  });
}

/** Un passage du worker : confirmations en attente, puis annonces demandées depuis l'admin. */
export async function traiterInscriptions(log: (l: string) => void = console.log): Promise<void> {
  // 1. Courriels de confirmation (plafonnés par heure : l'adresse saisie n'est pas vérifiée à ce stade).
  const dejaEnvoyes = await db.inscriptionDepartement.count({ where: { confirmationEnvoyeeLe: { gt: new Date(Date.now() - 3_600_000) } } });
  const place = Math.max(0, MAX_CONFIRMATIONS_PAR_HEURE - dejaEnvoyes);
  if (place > 0) {
    const attente = await db.inscriptionDepartement.findMany({
      where: { confirmeLe: null, confirmationEnvoyeeLe: null },
      include: { departement: { select: { nom: true } } },
      orderBy: { creeLe: "asc" },
      take: Math.min(place, 10),
    });
    for (const a of attente) {
      // Marqué avant l'envoi : en cas d'échec on ne réessaie pas en boucle (un nouvel essai ne revient qu'après 24 h, sur demande).
      const pris = await db.inscriptionDepartement.updateMany({ where: { id: a.id, confirmationEnvoyeeLe: null }, data: { confirmationEnvoyeeLe: new Date() } });
      if (pris.count !== 1) continue;
      await courrielConfirmation(a).catch((e) => log(`[alerte] confirmation non envoyée : ${e instanceof Error ? e.message : e}`));
    }
  }

  // 2. Annonces : l'admin pose un drapeau « prevenir:<département> » ; chaque adresse est supprimée une fois prévenue.
  const drapeaux = await db.etat.findMany({ where: { cle: { startsWith: "prevenir:" } } });
  for (const d of drapeaux) {
    const code = d.cle.slice("prevenir:".length);
    const dep = await db.departement.findUnique({ where: { code }, select: { code: true, nom: true, actif: true } });
    if (!dep || !dep.actif) {
      await db.etat.delete({ where: { cle: d.cle } }).catch(() => {});
      continue;
    }
    const lot = await db.inscriptionDepartement.findMany({ where: { departementCode: code, confirmeLe: { not: null } }, take: 20, orderBy: { creeLe: "asc" } });
    if (lot.length === 0) {
      await db.etat.delete({ where: { cle: d.cle } }).catch(() => {});
      log(`[alerte] ${dep.nom} : tous les inscrits ont été prévenus`);
      continue;
    }
    for (const a of lot) {
      try {
        await courrielAnnonce({ email: a.email, jeton: a.jeton, departement: dep });
        await db.inscriptionDepartement.delete({ where: { id: a.id } });
      } catch (e) {
        log(`[alerte] annonce non envoyée : ${e instanceof Error ? e.message : e}`);
        break; // on réessaiera au prochain passage
      }
    }
    log(`[alerte] ${dep.nom} : ${lot.length} inscrit(s) traité(s)`);
  }
}

/** Purge quotidienne : adresses non confirmées depuis 7 jours, et plus de 24 mois d'attente. */
export async function purgerInscriptions(log: (l: string) => void = console.log): Promise<number> {
  const sept = new Date(Date.now() - CONFIRMATION_JOURS * 86_400_000);
  const limite = new Date();
  limite.setUTCMonth(limite.getUTCMonth() - CONSERVATION_MOIS);
  const r = await db.inscriptionDepartement.deleteMany({
    where: { OR: [{ confirmeLe: null, creeLe: { lt: sept } }, { creeLe: { lt: limite } }] },
  });
  if (r.count) log(`[alerte] ${r.count} inscription(s) supprimée(s) (non confirmées ou trop anciennes)`);
  return r.count;
}
