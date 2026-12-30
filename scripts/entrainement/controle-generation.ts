/**
 * Contrôle en lecture seule : la couche de texte faite sur le poste est-elle équivalente à celle de Tesseract local ?
 * Pour quelques documents PUBLIÉS, on rend des pages de la version publique (déjà occultées), puis on produit le PDF d'une page
 * des deux façons et on compare les mots extraits (pdftotext). Ne modifie rien.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../../src/lib/db";
import { lirePublic } from "../../src/lib/stockage";
import { avecDossierTemporaire, DPI, executer, pagePdfDistante } from "../../src/lib/traitement/outils";

const mots = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}@.]+/u).filter((m) => m.length > 1);
async function texte(pdf: string): Promise<string[]> {
  return mots(await executer("pdftotext", ["-layout", pdf, "-"]));
}

async function main() {
  const docs = await db.document.findMany({ where: { statut: "PUBLIE", NOT: { cheminPublic: null } }, select: { id: true, cheminPublic: true }, orderBy: { id: "asc" }, take: 40 });
  let pages = 0, tl = 0, tp = 0, communs = 0, seulsLocal = 0, seulsPoste = 0, secL = 0, secP = 0;
  for (const d of docs.filter((_, i) => i % 4 === 0).slice(0, 8)) {
    await avecDossierTemporaire(async (dossier) => {
      const src = path.join(dossier, "public.pdf");
      await writeFile(src, await lirePublic(d.cheminPublic!));
      const base = path.join(dossier, "p");
      await executer("pdftoppm", ["-r", String(DPI), "-jpeg", "-jpegopt", "quality=72", "-singlefile", "-f", "1", "-l", "1", src, base]);
      const jpg = `${base}.jpg`;
      let t0 = Date.now();
      await executer("tesseract", [jpg, path.join(dossier, "local"), "-l", "fra", "--dpi", String(DPI), "pdf"]);
      secL += (Date.now() - t0) / 1000;
      t0 = Date.now();
      const distant = await pagePdfDistante(jpg, DPI);
      secP += (Date.now() - t0) / 1000;
      if (!distant) { console.log(`  ${d.id} : poste indisponible ou en échec`); return; }
      await writeFile(path.join(dossier, "poste.pdf"), distant);
      const a = await texte(path.join(dossier, "local.pdf")), b = await texte(path.join(dossier, "poste.pdf"));
      const sb = new Set(b), sa = new Set(a);
      pages++; tl += a.length; tp += b.length;
      communs += a.filter((m) => sb.has(m)).length;
      seulsLocal += a.filter((m) => !sb.has(m)).length;
      seulsPoste += b.filter((m) => !sa.has(m)).length;
    }).catch((e) => console.log(`  ${d.id} ignoré : ${e instanceof Error ? e.message.slice(0, 80) : e}`));
  }
  console.log(`pages comparées : ${pages}`);
  console.log(`mots : local ${tl}, poste ${tp} ; communs ${communs} ; seulement local ${seulsLocal} ; seulement poste ${seulsPoste}`);
  console.log(`temps moyen par page : local ${(secL / Math.max(1, pages)).toFixed(1)} s ; poste ${(secP / Math.max(1, pages)).toFixed(1)} s`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
