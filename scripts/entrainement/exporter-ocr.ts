/**
 * Jeu de test pour comparer des moteurs de lecture (OCR) : pages en 300 dpi des documents vérifiés (OCCULTE / PUBLIE)
 * dont des zones « coordonnées personnelles » ou « données bancaires » ont été validées par un humain.
 *   pages/<n>.png      page rendue
 *   zones.json         [{ n, zones: [{ motif, source, x, y, l, h }] }]  (coordonnées relatives, coin haut-gauche)
 * Choix : toutes les pages avec une zone tracée à la main (la détection les avait ratées), puis des pages avec zones
 * automatiques seules, au plus 2 par document. Sortie : archive tar sur la sortie standard (dossier de travail en mémoire).
 */
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../../src/lib/db";
import { lireOriginal } from "../../src/lib/stockage";
import { avecDossierTemporaire, executer } from "../../src/lib/traitement/outils";

const SORTIE = process.env.SORTIE ?? "/tmp/jeu-ocr";
const MAX_MANUELLES = 40;
const MAX_AUTO = 40;
const MOTIFS = ["DONNEES_BANCAIRES", "COORDONNEES_PERSO"] as const;

async function main() {
  const zones = await db.zoneOccultation.findMany({
    where: { motif: { in: [...MOTIFS] }, validee: true, document: { statut: { in: ["OCCULTE", "PUBLIE"] }, NOT: { cheminChiffre: "" } } },
    select: { documentId: true, page: true, motif: true, source: true, x: true, y: true, largeur: true, hauteur: true, document: { select: { cheminChiffre: true } } },
    orderBy: [{ documentId: "asc" }, { page: "asc" }],
  });
  type Cle = string;
  const pages = new Map<Cle, { doc: string; chemin: string; page: number; zones: typeof zones }>();
  for (const z of zones) {
    const k = `${z.documentId}:${z.page}`;
    if (!pages.has(k)) pages.set(k, { doc: z.documentId, chemin: z.document.cheminChiffre, page: z.page, zones: [] });
    pages.get(k)!.zones.push(z);
  }
  const toutes = [...pages.values()];
  const manuelles = toutes.filter((p) => p.zones.some((z) => z.source === "MANUEL")).slice(0, MAX_MANUELLES);
  const parDoc = new Map<string, number>();
  const auto = toutes
    .filter((p) => !p.zones.some((z) => z.source === "MANUEL"))
    .filter((p) => {
      const n = parDoc.get(p.doc) ?? 0;
      if (n >= 2) return false;
      parDoc.set(p.doc, n + 1);
      return true;
    })
    .slice(0, MAX_AUTO);
  const choix = [...manuelles, ...auto];
  console.error(`pages : ${manuelles.length} avec zones manuelles, ${auto.length} avec zones automatiques seules`);

  await mkdir(path.join(SORTIE, "pages"), { recursive: true });
  const meta: { n: number; zones: { motif: string; source: string; x: number; y: number; l: number; h: number }[] }[] = [];
  const parDocument = new Map<string, typeof choix>();
  for (const p of choix) parDocument.set(p.doc, [...(parDocument.get(p.doc) ?? []), p]);
  let n = 0;
  for (const [, liste] of parDocument) {
    await avecDossierTemporaire(async (dossier) => {
      const pdf = path.join(dossier, "o.pdf");
      await writeFile(pdf, await lireOriginal(liste[0].chemin), { mode: 0o600 });
      for (const p of liste) {
        const base = path.join(dossier, `p${p.page}`);
        await executer("pdftoppm", ["-r", "300", "-png", "-singlefile", "-f", String(p.page), "-l", String(p.page), pdf, base]);
        n++;
        await copyFile(`${base}.png`, path.join(SORTIE, "pages", `${n}.png`));
        meta.push({ n, zones: p.zones.map((z) => ({ motif: z.motif, source: z.source, x: z.x, y: z.y, l: z.largeur, h: z.hauteur })) });
      }
    }).catch((e) => console.error(`document ignoré (${e instanceof Error ? e.message.slice(0, 100) : e})`));
  }
  await writeFile(path.join(SORTIE, "zones.json"), JSON.stringify(meta));
  const z = meta.flatMap((m) => m.zones);
  console.error(`${meta.length} pages ; zones : ${z.filter((x) => x.source === "MANUEL").length} manuelles, ${z.filter((x) => x.source === "AUTO").length} automatiques`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
