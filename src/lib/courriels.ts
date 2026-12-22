/**
 * Synchronisation des courriels de la plateforme depuis Gmail (lecture seule).
 * Seuls les messages qui correspondent à GMAIL_REQUETE sont copiés : le reste de la boîte (scolarité,
 * courriers personnels…) n'est jamais enregistré par la plateforme.
 */
import { db } from "./db";
import { lireCourrielGmail, listerPage } from "./gmail";
import { normaliser } from "./texte";

const ADRESSES = (process.env.GMAIL_ADRESSES ?? "le-petit-grand-livre@antaria-systems.fr,contact.lpgl@antaria-systems.fr").split(",").map((a) => a.trim()).filter(Boolean);

/**
 * Uniquement les échanges liés à la plateforme : objets « communication de documents administratifs »
 * ou « CRPA » (avec la faute courante « CPRA »), refus de livraison adressés à la plateforme, et tout
 * ce qui arrive sur l'adresse de contact. Surchargeable par GMAIL_REQUETE.
 */
export function requeteSynchro(): string {
  if (process.env.GMAIL_REQUETE) return process.env.GMAIL_REQUETE;
  const [principale, contact] = ADRESSES;
  const bornes = [`(from:mailer-daemon to:${principale})`, contact ? `to:${contact}` : ""].filter(Boolean).join(" ");
  return `{subject:"communication de documents administratifs" subject:CRPA subject:CPRA ${bornes}} -in:drafts`;
}

/** Marque ce qui concerne la plateforme (toujours vrai avec la requête par défaut ; utile si GMAIL_REQUETE élargit). */
export function concernePlateforme(c: { de: string; a: string; cc: string; sujet: string }, communeCode: string | null): boolean {
  if (communeCode) return true;
  const adr = `${c.de} ${c.a} ${c.cc}`.toLowerCase();
  return ADRESSES.some((a) => adr.includes(a.toLowerCase())) || /communication de documents administratifs|\b(CRPA|CPRA)\b/i.test(c.sujet);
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

async function enregistrer(ids: string[]): Promise<number> {
  const connus = new Set((await db.courriel.findMany({ where: { gmailId: { in: ids } }, select: { gmailId: true } })).map((c) => c.gmailId));
  let n = 0;
  for (const id of ids.filter((i) => !connus.has(i))) {
    const c = await lireCourrielGmail(id);
    const sortant = c.libelles.includes("SENT");
    const communeCode = await communeDuCourriel(c.sujet, c.de, c.a);
    const plateforme = concernePlateforme(c, communeCode);
    const demandeId = communeCode ? ((await db.demande.findFirst({ where: { communeCode }, orderBy: { annee: "desc" }, select: { id: true } }))?.id ?? null) : null;
    await db.courriel.create({
      data: {
        gmailId: c.gmailId, threadId: c.threadId, de: c.de.slice(0, 500), a: c.a.slice(0, 1000), cc: c.cc.slice(0, 1000), sujet: c.sujet.slice(0, 500), date: c.date,
        corps: c.corps.replace(/\u0000/g, ""), libelles: c.libelles, sortant, plateforme, pieces: c.pieces, communeCode, demandeId,
        // Ce que nous avons envoyé n'est pas « à traiter ».
        traite: sortant, traiteLe: sortant ? new Date() : null,
      },
    });
    n++;
  }
  return n;
}

const CLE_RETRO = "gmail:retro";
const CLE_COMPLET = "gmail:complet";

/** Passe complète sur toutes les pages (rattrape les messages décalés par l'arrivée de nouveaux courriels pendant le rattrapage). */
export async function reconcilierTout(): Promise<number> {
  const requete = requeteSynchro();
  let jeton: string | undefined;
  let n = 0;
  do {
    const page = await listerPage(requete, jeton);
    n += await enregistrer(page.ids);
    jeton = page.suivante || undefined;
  } while (jeton);
  await db.etat.upsert({ where: { cle: CLE_COMPLET }, create: { cle: CLE_COMPLET, valeur: new Date().toISOString() }, update: { valeur: new Date().toISOString() } });
  return n;
}
export const lireRetro = async () => (await db.etat.findUnique({ where: { cle: CLE_RETRO } }))?.valeur ?? "";
const ecrireRetro = (valeur: string) => db.etat.upsert({ where: { cle: CLE_RETRO }, create: { cle: CLE_RETRO, valeur }, update: { valeur } });

/**
 * Deux étapes : (1) les messages les plus récents, à chaque passage ; (2) le rattrapage de l'historique,
 * 100 messages par passage en remontant dans le temps, jusqu'à avoir tout copié (état « gmail:retro »).
 */
export async function synchroniserCourriels(log: (l: string) => void = console.log, etapesRetro = 1): Promise<{ nouveaux: number; retroFini: boolean }> {
  const connexion = await db.connexionGmail.findUnique({ where: { id: "principale" } });
  if (!connexion) return { nouveaux: 0, retroFini: true };
  try {
    const requete = requeteSynchro();
    let nouveaux = await enregistrer((await listerPage(requete)).ids);
    let retro = await lireRetro();
    for (let i = 0; i < etapesRetro && retro !== "fini"; i++) {
      const page = await listerPage(requete, retro || undefined);
      nouveaux += await enregistrer(page.ids);
      retro = page.suivante || "fini";
      await ecrireRetro(retro);
    }
    // Courriels déjà reconnus pour une commune dont la demande a été créée depuis.
    // Une fois l'historique copié, passe complète toutes les 6 heures.
    if (retro === "fini") {
      const dernier = (await db.etat.findUnique({ where: { cle: CLE_COMPLET } }))?.valeur;
      if (!dernier || Date.now() - new Date(dernier).getTime() > 6 * 3600_000) nouveaux += await reconcilierTout();
    }
    await db.$executeRaw`UPDATE "Courriel" c SET "demandeId" = (SELECT d."id" FROM "Demande" d WHERE d."communeCode" = c."communeCode" ORDER BY d."annee" DESC LIMIT 1) WHERE c."communeCode" IS NOT NULL AND c."demandeId" IS NULL`;
    await db.connexionGmail.update({ where: { id: "principale" }, data: { derniereSyncLe: new Date(), derniereErreur: null } });
    if (nouveaux) log(`[gmail] ${nouveaux} courriel(s) copié(s)${retro === "fini" ? "" : " (historique en cours)"}`);
    return { nouveaux, retroFini: retro === "fini" };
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
