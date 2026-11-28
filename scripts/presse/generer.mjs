/**
 * Documents et visuels de l'espace presse, générés depuis un site en marche (Playwright, Chromium) :
 * communiqué et dossier de presse en PDF, captures d'écran, logos, kit visuels (ZIP).
 * Lancé par scripts/presse/generer.sh, qui fournit Playwright et le dossier de sortie (/sortie).
 */
import { readFile, writeFile } from "node:fs/promises";
import JSZip from "jszip";
import { chromium } from "playwright";

const BASE = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const SORTIE = "/sortie";
const NOM = "Le Petit Grand Livre";
const COMMUNE = "/communes/lavalette-11199";

const navigateur = await chromium.launch();
const page = async (options = {}) =>
  navigateur.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, colorScheme: "light", reducedMotion: "reduce", ...options });

// ── Captures d'écran ──
async function capture(fichier, chemin, { options, avant } = {}) {
  const p = await page(options);
  await p.goto(BASE + chemin, { waitUntil: "networkidle" });
  if (avant) await avant(p);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${SORTIE}/${fichier}` });
  await p.close();
  console.log("capture", fichier);
}
await capture("fiche-commune.png", COMMUNE);
// Les onglets de la fiche restent collés en haut : la section commence juste en dessous.
await capture("fiche-essentiel.png", COMMUNE, {
  avant: (p) => p.evaluate(() => window.scrollTo(0, document.getElementById("essentiel").getBoundingClientRect().top + window.scrollY - 72)),
});
await capture("departement.png", "/departements/11");
await capture("mobile.png", COMMUNE, { options: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } });

// ── Logos (police du site : on garde la feuille de style d'une page du site) ──
const icone = await readFile("/icone.svg", "utf8");
async function logo(fichier, couleurTexte) {
  const p = await page({ deviceScaleFactor: 3 });
  await p.goto(BASE + "/presse/communique", { waitUntil: "networkidle" });
  await p.evaluate(
    ([svg, couleur]) => {
      document.documentElement.style.background = "transparent";
      document.body.style.background = "transparent";
      document.body.innerHTML = `<div id="logo" style="display:inline-flex;align-items:center;gap:22px;padding:12px;font-family:var(--police),sans-serif">
        <div style="width:104px;height:104px">${svg.replace("<svg", '<svg width="104" height="104"')}</div>
        <div style="font-weight:800;font-size:46px;line-height:1.02;letter-spacing:0.02em;text-transform:uppercase;color:${couleur}">Le Petit<br>Grand Livre</div></div>`;
    },
    [icone, couleurTexte],
  );
  await p.locator("#logo").screenshot({ path: `${SORTIE}/${fichier}`, omitBackground: true });
  await p.close();
  console.log("logo", fichier);
}
await logo("logo-horizontal.png", "#1b3d8f");
await logo("logo-horizontal-blanc.png", "#ffffff");
{
  const p = await page({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  await p.setContent(`<html><body style="margin:0;background:transparent">${icone.replace("<svg", '<svg width="1024" height="1024"')}</body></html>`);
  await p.screenshot({ path: `${SORTIE}/logo-carre.png`, omitBackground: true, clip: { x: 0, y: 0, width: 1024, height: 1024 } });
  await p.close();
  await writeFile(`${SORTIE}/logo-carre.svg`, icone);
  console.log("logo logo-carre.png / .svg");
}

// ── PDF ──
const pied = (titre) => `<div style="width:100%;padding:0 18mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif;font-size:7.5pt;color:#5d6573">
  <span>${NOM} · ${titre}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
async function pdf(fichier, chemin, titre) {
  const p = await page();
  await p.goto(BASE + chemin, { waitUntil: "networkidle" });
  await p.emulateMedia({ media: "print" });
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({
    path: `${SORTIE}/${fichier}`,
    format: "A4",
    printBackground: true,
    margin: { top: "16mm", bottom: "18mm", left: "18mm", right: "18mm" },
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate: pied(titre),
  });
  await p.close();
  console.log("pdf", fichier);
}
await pdf("communique-de-presse-le-petit-grand-livre.pdf", "/presse/communique", "Communiqué de presse");
await pdf("dossier-de-presse-le-petit-grand-livre.pdf", "/presse/dossier", "Dossier de presse");
await navigateur.close();

// ── Kit visuels ──
const zip = new JSZip();
const dossier = zip.folder("kit-visuels-le-petit-grand-livre");
for (const f of ["logo-horizontal.png", "logo-horizontal-blanc.png", "logo-carre.png", "logo-carre.svg"]) dossier.folder("logos").file(f, await readFile(`${SORTIE}/${f}`));
for (const f of ["fiche-commune.png", "fiche-essentiel.png", "departement.png", "mobile.png"]) dossier.folder("captures").file(f, await readFile(`${SORTIE}/${f}`));
dossier.file(
  "LISEZMOI.txt",
  `${NOM} : kit visuels\n\nLogos et captures d'écran libres de reproduction pour illustrer un article sur ${NOM},\navec la mention « ${NOM} ». Merci de ne pas modifier les logos.\n\n- logos/logo-horizontal.png : sur fond clair\n- logos/logo-horizontal-blanc.png : sur fond sombre ou photo\n- logos/logo-carre.png et .svg : icône seule\n- captures/ : la plateforme (ordinateur et téléphone)\n\nCommuniqué, dossier de presse et contact : ${BASE.startsWith("http://127.0.0.1") ? "https://lpgl.antaria-systems.fr" : BASE}/presse\n`.replace(/\n/g, "\r\n"),
);
await writeFile(`${SORTIE}/kit-visuels-le-petit-grand-livre.zip`, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log("zip kit-visuels-le-petit-grand-livre.zip");
