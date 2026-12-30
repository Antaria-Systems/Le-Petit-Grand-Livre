/**
 * Jeu d'entraînement du détecteur de signatures (format YOLO), à partir des documents DÉJÀ VÉRIFIÉS
 * par un humain (statuts OCCULTE et PUBLIE) : toute signature de ces pages est donc marquée.
 *   images/{train,val}/<n>.jpg   pages rendues à 150 dpi
 *   labels/{train,val}/<n>.txt   « classe x_centre y_centre largeur hauteur » (0 → 1), une ligne par zone
 *     classe 0 = signature / paraphe / tampon (grande zone) ; classe 1 = nom écrit en toutes lettres (ligne de texte basse).
 *     Le motif SIGNATURE de la base mélange les deux : la taille de la zone les sépare (deux populations nettes).
 *   manifeste.csv                n, jeu, commune (code INSEE), catégorie, nb de signatures
 *   signatures.yaml              description du jeu pour Ultralytics
 * Séparation apprentissage / validation PAR DOCUMENT (jamais deux pages d'un même document de part et d'autre).
 * Pages sans signature : gardées à raison d'au plus 1,5 par page avec signature (contre-exemples : texte, tampons, logos).
 * Les noms et identifiants de documents n'apparaissent pas dans le jeu. Sortie : archive tar sur la sortie standard.
 * Usage (conteneur « tools », /tmp en mémoire) : node --import tsx scripts/entrainement/exporter-signatures.ts | tar -cf - …
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../../src/lib/db";
import { lireOriginal } from "../../src/lib/stockage";
import { avecDossierTemporaire, executer } from "../../src/lib/traitement/outils";

const SORTIE = process.env.SORTIE ?? "/tmp/jeu";
const DPI = 150;
const NEGATIFS_PAR_POSITIF = 1.5;
const PART_VALIDATION = 0.2;

/** Ligne de texte (nom) plutôt que signature : zone basse et allongée. */
const estNomEnLigne = (z: { largeur: number; hauteur: number }) => z.hauteur < 0.042 && z.largeur > 0.08;
const u = (s: string) => parseInt(createHash("sha256").update(s).digest("hex").slice(0, 8), 16) / 0xffffffff;
const log = (...a: unknown[]) => console.error(...a);

async function main() {
  const docs = await db.document.findMany({
    where: { statut: { in: ["OCCULTE", "PUBLIE"] }, NOT: { cheminChiffre: "" }, zones: { some: { motif: "SIGNATURE" } } },
    select: { id: true, cheminChiffre: true, categorie: true, commune: { select: { code: true } } },
    orderBy: { id: "asc" },
  });
  for (const j of ["train", "val"]) {
    await mkdir(path.join(SORTIE, "images", j), { recursive: true });
    await mkdir(path.join(SORTIE, "labels", j), { recursive: true });
  }
  const manifeste = ["n,jeu,commune,categorie,signatures"];
  let n = 0;
  const comptes = { train: { pages: 0, sig: 0 }, val: { pages: 0, sig: 0 } };

  for (const d of docs) {
    const jeu = u(`jeu:${d.id}`) < PART_VALIDATION ? "val" : "train";
    const zones = await db.zoneOccultation.findMany({ where: { documentId: d.id, motif: "SIGNATURE" } });
    const parPage = new Map<number, typeof zones>();
    for (const z of zones) parPage.set(z.page, [...(parPage.get(z.page) ?? []), z]);
    try {
      await avecDossierTemporaire(async (dossier) => {
        const pdf = path.join(dossier, "o.pdf");
        await writeFile(pdf, await lireOriginal(d.cheminChiffre), { mode: 0o600 });
        await executer("pdftoppm", ["-r", String(DPI), "-jpeg", "-jpegopt", "quality=85", pdf, path.join(dossier, "p")], 600_000);
        const images = (await readdir(dossier)).filter((f) => /^p-\d+\.jpg$/.test(f));
        const numero = (f: string) => Number(f.match(/\d+/)![0]);
        const positives = images.filter((f) => parPage.has(numero(f)));
        const negatives = images
          .filter((f) => !parPage.has(numero(f)))
          .sort((a, b) => u(`neg:${d.id}:${a}`) - u(`neg:${d.id}:${b}`))
          .slice(0, Math.ceil(positives.length * NEGATIFS_PAR_POSITIF));
        for (const f of [...positives, ...negatives]) {
          const zs = parPage.get(numero(f)) ?? [];
          n++;
          await copyFile(path.join(dossier, f), path.join(SORTIE, "images", jeu, `${n}.jpg`));
          await writeFile(
            path.join(SORTIE, "labels", jeu, `${n}.txt`),
            zs.map((z) => `${estNomEnLigne(z) ? 1 : 0} ${(z.x + z.largeur / 2).toFixed(6)} ${(z.y + z.hauteur / 2).toFixed(6)} ${z.largeur.toFixed(6)} ${z.hauteur.toFixed(6)}`).join("\n") + (zs.length ? "\n" : ""),
          );
          manifeste.push(`${n},${jeu},${d.commune.code},${d.categorie},${zs.length}`);
          comptes[jeu].pages++;
          comptes[jeu].sig += zs.length;
        }
      });
    } catch (e) {
      log(`document ignoré (${e instanceof Error ? e.message.slice(0, 120) : e})`);
    }
  }
  await writeFile(path.join(SORTIE, "manifeste.csv"), manifeste.join("\n") + "\n");
  await writeFile(path.join(SORTIE, "signatures.yaml"), "path: /jeu\ntrain: images/train\nval: images/val\nnames:\n  0: signature\n  1: nom_en_ligne\n");
  log(`documents : ${docs.length} ; apprentissage : ${comptes.train.pages} pages / ${comptes.train.sig} signatures ; validation : ${comptes.val.pages} pages / ${comptes.val.sig} signatures`);
  await db.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
