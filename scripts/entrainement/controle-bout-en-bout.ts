/**
 * Contrôle en lecture seule de la chaîne complète (page 300 dpi → poste distant → signatures repérées par le modèle),
 * comparée aux zones SIGNATURE déjà validées par un humain. Seuls les documents du jeu de VALIDATION (jamais vus à
 * l'entraînement) sont utilisés. Ne modifie rien en base.
 */
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../../src/lib/db";
import { lireOriginal } from "../../src/lib/stockage";
import { analysePage, avecDossierTemporaire, DPI_OCR, executer } from "../../src/lib/traitement/outils";

const u = (s: string) => parseInt(createHash("sha256").update(s).digest("hex").slice(0, 8), 16) / 0xffffffff;
type Z = { x: number; y: number; largeur: number; hauteur: number };
const grande = (z: Z) => !(z.hauteur < 0.042 && z.largeur > 0.08); // les noms en ligne ne sont pas la cible du modèle
function iou(a: Z, b: Z) {
  const w = Math.max(0, Math.min(a.x + a.largeur, b.x + b.largeur) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.hauteur, b.y + b.hauteur) - Math.max(a.y, b.y));
  return (w * h) / (a.largeur * a.hauteur + b.largeur * b.hauteur - w * h);
}

async function main() {
  const docs = await db.document.findMany({
    where: { statut: { in: ["OCCULTE", "PUBLIE"] }, NOT: { cheminChiffre: "" }, zones: { some: { motif: "SIGNATURE" } } },
    select: { id: true, cheminChiffre: true },
    orderBy: { id: "asc" },
  });
  const validation = docs.filter((d) => u(`jeu:${d.id}`) < 0.2);
  console.log(`${validation.length} documents de validation`);
  let vp = 0, manque = 0, fausses = 0, pagesVues = 0, sansDetecteur = 0;
  for (const d of validation) {
    const zones = await db.zoneOccultation.findMany({ where: { documentId: d.id, motif: "SIGNATURE" } });
    const parPage = new Map<number, Z[]>();
    for (const z of zones.filter((z) => grande(z))) parPage.set(z.page, [...(parPage.get(z.page) ?? []), z]);
    await avecDossierTemporaire(async (dossier) => {
      const pdf = path.join(dossier, "o.pdf");
      await writeFile(pdf, await lireOriginal(d.cheminChiffre), { mode: 0o600 });
      for (const [page, verite] of parPage) {
        const png = path.join(dossier, `p${page}`);
        await executer("pdftoppm", ["-r", String(DPI_OCR), "-png", "-singlefile", "-f", String(page), "-l", String(page), pdf, png]);
        const r = await analysePage(`${png}.png`, DPI_OCR);
        if (!r.signatures) { sansDetecteur++; continue; }
        pagesVues++;
        const pris = new Set<number>();
        for (const v of verite) {
          const i = r.signatures.findIndex((s, k) => !pris.has(k) && iou(v, s) >= 0.5);
          if (i >= 0) { vp++; pris.add(i); } else manque++;
        }
        fausses += r.signatures.length - pris.size;
      }
    });
  }
  console.log(`pages contrôlées : ${pagesVues} (sans détecteur actif : ${sansDetecteur})`);
  console.log(`signatures validées : ${vp + manque} ; retrouvées : ${vp} (${Math.round((100 * vp) / Math.max(1, vp + manque))} %) ; fausses propositions : ${fausses} (${(fausses / Math.max(1, pagesVues)).toFixed(2)} par page de ce contrôle)`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
