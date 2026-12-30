import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ZoneDetectee } from "./detection";
import { promisify } from "node:util";

const exec = promisify(execFile);

/** Résolution des aperçus et des PDF publics. */
export const DPI = 200;
/** Résolution de l'OCR de détection : à 200 dpi, des petits textes (en-têtes en italique) sont manqués. */
export const DPI_OCR = 300;

/** Délai maximal par défaut d'un outil externe (une page) : au-delà, il est tué. */
export const DELAI_OUTIL_MS = 180_000;

/**
 * Lance un outil externe (pdftoppm, tesseract…) avec un délai maximal : un fichier piégé ou
 * illisible ne doit jamais bloquer le worker indéfiniment.
 */
export async function executer(cmd: string, args: string[], delaiMs = DELAI_OUTIL_MS): Promise<string> {
  try {
    const { stdout } = await exec(cmd, args, { maxBuffer: 64 * 1024 * 1024, timeout: delaiMs, killSignal: "SIGKILL" });
    return stdout;
  } catch (e) {
    const err = e as { killed?: boolean; signal?: string; stderr?: string; message?: string };
    if (err.killed || err.signal === "SIGKILL") throw new Error(`${cmd} : délai de ${Math.round(delaiMs / 1000)} s dépassé, traitement interrompu`);
    throw new Error(`${cmd} : ${(err.stderr || err.message || String(e)).slice(0, 300)}`);
  }
}

/** Dossier temporaire privé, supprimé quoi qu'il arrive après usage. */
export async function avecDossierTemporaire<T>(fn: (dossier: string) => Promise<T>): Promise<T> {
  const dossier = await mkdtemp(path.join(os.tmpdir(), "doc-"));
  try {
    return await fn(dossier);
  } finally {
    await rm(dossier, { recursive: true, force: true });
  }
}

/** Rend chaque page du PDF en PNG ; renvoie les chemins triés par numéro de page. */
export async function rendrePages(pdf: string, dossier: string, dpi = DPI): Promise<string[]> {
  await executer("pdftoppm", ["-r", String(dpi), "-png", pdf, path.join(dossier, "p")]);
  const fichiers = (await readdir(dossier)).filter((f) => /^p-\d+\.png$/.test(f));
  fichiers.sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  return fichiers.map((f) => path.join(dossier, f));
}

export type Mot = { texte: string; x: number; y: number; l: number; h: number; ligne: string; conf: number };

/** Découpe la sortie TSV de tesseract en mots (niveau 5) avec leur boîte englobante. */
export function lireTsv(tsv: string): Mot[] {
  const mots: Mot[] = [];
  for (const ligne of tsv.split("\n").slice(1)) {
    const c = ligne.split("\t");
    if (c.length < 12 || c[0] !== "5") continue; // niveau 5 = mot
    const texte = c[11].trim();
    if (!texte) continue;
    const [x, y, l, h, conf] = [c[6], c[7], c[8], c[9], c[10]].map(Number);
    if (![x, y, l, h].every(Number.isFinite)) throw new Error("sortie OCR incohérente");
    mots.push({ texte, x, y, l, h, ligne: `${c[2]}-${c[3]}-${c[4]}`, conf });
  }
  return mots;
}

/** OCR local d'une image (tesseract sur ce serveur). */
export async function ocr(image: string, dpi = DPI): Promise<Mot[]> {
  return lireTsv(await executer("tesseract", [image, "stdout", "-l", "fra", "--dpi", String(dpi), "tsv"]));
}

/** Poste distant (passerelle) joignable ? Résultat gardé quelques secondes pour ne pas interroger à chaque page. */
let posteVu = { le: 0, actif: false };
export async function posteDistantActif(): Promise<boolean> {
  const url = process.env.PASSERELLE_URL;
  if (!url || !process.env.PASSERELLE_JETON) return false;
  if (Date.now() - posteVu.le < 5_000) return posteVu.actif;
  let actif = false;
  try {
    const r = await fetch(`${url}/interne/etat`, { headers: { authorization: `Bearer ${process.env.PASSERELLE_JETON}` }, signal: AbortSignal.timeout(3_000) });
    actif = r.ok && ((await r.json()) as { poste?: boolean }).poste === true;
  } catch {
    actif = false;
  }
  posteVu = { le: Date.now(), actif };
  return actif;
}

export type AnalysePage = { mots: Mot[]; signatures: ZoneDetectee[] | null };

/** Réponse du poste : JSON {tsv, signatures} (détecteur actif) ou TSV seul (ancien poste / détecteur absent). */
export function lireReponse(texte: string): AnalysePage {
  if (!texte.startsWith("{")) return { mots: lireTsv(texte), signatures: null };
  const r = JSON.parse(texte) as { tsv: string; signatures?: { x: number; y: number; l: number; h: number }[] };
  const borne = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : NaN);
  const signatures = (r.signatures ?? [])
    .map((b) => ({ x: borne(b.x), y: borne(b.y), largeur: borne(b.l), hauteur: borne(b.h), motif: "SIGNATURE" as const }))
    .filter((z) => [z.x, z.y, z.largeur, z.hauteur].every(Number.isFinite) && z.largeur > 0.005 && z.hauteur > 0.005);
  return { mots: lireTsv(r.tsv), signatures: r.signatures ? signatures : null };
}

/**
 * Lecture d'une page : sur le poste de confiance s'il est connecté (texte + signatures repérées par le modèle),
 * sinon (ou en cas d'échec : poste éteint en cours de route, délai, réponse incohérente) sur ce serveur (texte seul).
 * Ne bloque donc jamais le traitement.
 */
export async function analysePage(image: string, dpi = DPI): Promise<AnalysePage> {
  if (await posteDistantActif()) {
    try {
      const png = await readFile(image);
      const r = await fetch(`${process.env.PASSERELLE_URL}/interne/ocr?dpi=${dpi}`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.PASSERELLE_JETON}`, "content-type": "image/png" },
        body: new Uint8Array(png),
        signal: AbortSignal.timeout(170_000),
      });
      if (r.ok) return lireReponse(await r.text());
      console.warn(`[ocr] poste distant : ${r.status}, repli sur l'OCR local`);
    } catch (e) {
      console.warn(`[ocr] poste distant : ${e instanceof Error ? e.message : e}, repli sur l'OCR local`);
    }
    posteVu = { le: Date.now(), actif: false }; // pas de nouvel essai avant 5 s
  }
  return { mots: await ocr(image, dpi), signatures: null };
}

/**
 * Page DÉJÀ OCCULTÉE (JPEG) → PDF d'une page avec couche de texte invisible, fait sur le poste de confiance.
 * Ne reçoit que ce qui sera publié, jamais un original. Retourne null si le poste est indisponible ou échoue
 * (l'appelant se rabat alors sur Tesseract local).
 */
export async function pagePdfDistante(jpg: string, dpi: number): Promise<Buffer | null> {
  if (!(await posteDistantActif())) return null;
  try {
    const r = await fetch(`${process.env.PASSERELLE_URL}/interne/ocr?dpi=${dpi}&mode=pdf`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.PASSERELLE_JETON}`, "content-type": "image/jpeg" },
      body: new Uint8Array(await readFile(jpg)),
      signal: AbortSignal.timeout(170_000),
    });
    if (!r.ok) throw new Error(String(r.status));
    const pdf = Buffer.from((await r.text()).trim(), "base64");
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("réponse sans PDF");
    return pdf;
  } catch (e) {
    console.warn(`[génération] poste distant : ${e instanceof Error ? e.message : e}, repli sur Tesseract local`);
    posteVu = { le: Date.now(), actif: false };
    return null;
  }
}

/** Compatibilité : texte seul. */
export async function ocrPage(image: string, dpi = DPI): Promise<Mot[]> {
  return (await analysePage(image, dpi)).mots;
}

/** Zones du modèle + zones de la détection à règles, sans doublon (une zone à règles recouverte à plus de 30 % par une zone du modèle est écartée). */
export function fusionnerSignatures(modele: ZoneDetectee[], regles: ZoneDetectee[]): ZoneDetectee[] {
  const iou = (a: ZoneDetectee, b: ZoneDetectee) => {
    const w = Math.max(0, Math.min(a.x + a.largeur, b.x + b.largeur) - Math.max(a.x, b.x));
    const h = Math.max(0, Math.min(a.y + a.hauteur, b.y + b.hauteur) - Math.max(a.y, b.y));
    const i = w * h;
    return i / (a.largeur * a.hauteur + b.largeur * b.hauteur - i);
  };
  return [...modele, ...regles.filter((r) => !modele.some((m) => iou(m, r) > 0.3))];
}
