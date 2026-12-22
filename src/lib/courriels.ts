/**
 * Synchronisation des courriels de la plateforme depuis Gmail (lecture seule).
 * Seuls les messages qui correspondent à GMAIL_REQUETE sont copiés : le reste de la boîte (scolarité,
 * courriers personnels…) n'est jamais enregistré par la plateforme.
 */
import { db } from "./db";
import { lireCourrielGmail, listerIds } from "./gmail";
import { normaliser } from "./texte";

const ADRESSES = (process.env.GMAIL_ADRESSES ?? "le-petit-grand-livre@antaria-systems.fr,contact.lpgl@antaria-systems.fr").split(",").map((a) => a.trim()).filter(Boolean);
const DEPUIS = process.env.GMAIL_DEPUIS ?? "2026/11/25";

export function requeteSynchro(): string {
  if (process.env.GMAIL_REQUETE) return process.env.GMAIL_REQUETE;
  const adr = ADRESSES.flatMap((a) => [`to:${a}`, `from:${a}`, `cc:${a}`]).join(" ");
  return `after:${DEPUIS} {${adr} subject:"communication de documents administratifs"}`;
}

/** Retrouve la commune d'un message d'après son objet (« … — Laprade, exercice 2025 ») ou l'adresse de l'expéditeur. */
export async function communeDuCourriel(sujet: string, de: string, a: string): Promise<string | null> {
  const m = sujet.match(/[—–-]\s*([^—–]+?),?\s+exercice/i) ?? sujet.match(/commune\s+(?:de\s+|d['’]\s*|du\s+|des\s+)?(.+?),?\s+exercice/i);
  if (m) {
    const nom = normaliser(m[1]).replace(/^(?:la|le|les|l) /, "");
    const trouvees = await db.commune.findMany({ where: { OR: [{ nomRecherche: normaliser(m[1]) }, { nomRecherche: nom }] }, select: { code: true } });
    if (trouvees.length === 1) return trouvees[0].code;
  }
  const adresses = [...new Set([...(de + " " + a).matchAll(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi)].map((x) => x[0].toLowerCase()))].filter((x) => !ADRESSES.includes(x) && !x.endsWith("@antaria-systems.fr"));
  if (adresses.length) {
    const c = await db.commune.findMany({ where: { mairieEmail: { in: adresses, mode: "insensitive" } }, select: { code: true } });
    if (c.length === 1) return c[0].code;
  }
  return null;
}

export async function synchroniserCourriels(log: (l: string) => void = console.log): Promise<{ nouveaux: number }> {
  const connexion = await db.connexionGmail.findUnique({ where: { id: "principale" } });
  if (!connexion) return { nouveaux: 0 };
  try {
    const ids = await listerIds(requeteSynchro(), 500);
    const connus = new Set((await db.courriel.findMany({ where: { gmailId: { in: ids } }, select: { gmailId: true } })).map((c) => c.gmailId));
    let nouveaux = 0;
    for (const id of ids.filter((i) => !connus.has(i))) {
      const c = await lireCourrielGmail(id);
      const sortant = c.libelles.includes("SENT") || /@antaria-systems\.fr/i.test(c.de);
      await db.courriel.create({
        data: {
          gmailId: c.gmailId, threadId: c.threadId, de: c.de.slice(0, 500), a: c.a.slice(0, 1000), cc: c.cc.slice(0, 1000), sujet: c.sujet.slice(0, 500), date: c.date,
          corps: c.corps, libelles: c.libelles, sortant, pieces: c.pieces, communeCode: await communeDuCourriel(c.sujet, c.de, c.a),
          // Ce que nous avons envoyé n'est pas « à traiter ».
          traite: sortant, traiteLe: sortant ? new Date() : null,
        },
      });
      nouveaux++;
    }
    await db.connexionGmail.update({ where: { id: "principale" }, data: { derniereSyncLe: new Date(), derniereErreur: null } });
    if (nouveaux) log(`[gmail] ${nouveaux} nouveau(x) courriel(s)`);
    return { nouveaux };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.connexionGmail.update({ where: { id: "principale" }, data: { derniereErreur: msg.slice(0, 500) } }).catch(() => {});
    throw e;
  }
}

/** Suppression après la durée de conservation des correspondances (cinq ans). */
export async function purgerCourriels(): Promise<void> {
  const limite = new Date();
  limite.setUTCFullYear(limite.getUTCFullYear() - 5);
  await db.courriel.deleteMany({ where: { date: { lt: limite } } });
}
