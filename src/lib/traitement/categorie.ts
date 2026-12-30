/**
 * Suggestion de catégorie d'un document d'après son texte (modèle appris : TF-IDF + régression logistique,
 * voir scripts/entrainement/categorie.py). Mêmes formules que scikit-learn : découpage en mots, mots et paires de mots,
 * 1 + ln(fréquence) × idf, norme L2 par bloc (corps du texte, puis 500 premiers caractères), puis softmax.
 * C'est une AIDE : la catégorie n'est jamais changée toute seule.
 */
import { readFileSync } from "node:fs";
import type { CategorieDocument } from "../../generated/prisma/enums";

type Bloc = { termes: Record<string, [number, number]>; n: number };
type Modele = { classes: string[]; mot: string; corps: Bloc; tete: Bloc; coef: number[][]; biais: number[] };

let modele: Modele | null = null;
const charger = (): Modele => (modele ??= JSON.parse(readFileSync(new URL("./modele-categorie.json", import.meta.url), "utf8")) as Modele);

const preparer = (t: string) => t.toLowerCase().replace(/\d+/g, "0");
const enteteDe = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 500);

/** Vecteur TF-IDF normalisé d'un bloc : [indice du terme, valeur]. */
function vectoriser(texte: string, bloc: Bloc, motif: RegExp): [number, number][] {
  const mots = preparer(texte).match(motif) ?? [];
  const termes = [...mots];
  for (let i = 0; i + 1 < mots.length; i++) termes.push(`${mots[i]} ${mots[i + 1]}`);
  const frequences = new Map<number, [number, number]>(); // indice → [fréquence, idf]
  for (const t of termes) {
    const entree = bloc.termes[t];
    if (!entree) continue;
    const f = frequences.get(entree[0]);
    if (f) f[0]++;
    else frequences.set(entree[0], [1, entree[1]]);
  }
  const v: [number, number][] = [...frequences].map(([i, [f, idf]]) => [i, (1 + Math.log(f)) * idf]);
  const norme = Math.sqrt(v.reduce((s, [, x]) => s + x * x, 0));
  return norme > 0 ? v.map(([i, x]) => [i, x / norme]) : [];
}

export type SuggestionCategorie = { categorie: CategorieDocument; score: number };

/** Meilleure catégorie et sa probabilité ; null si le texte est trop court ou si le modèle n'est pas assez sûr. */
export function suggererCategorie(texte: string, seuil = 0.4): SuggestionCategorie | null {
  if (texte.trim().length < 40) return null;
  const m = charger();
  const motif = new RegExp(m.mot, "g");
  const corps = vectoriser(texte, m.corps, motif);
  const haut = vectoriser(enteteDe(texte), m.tete, motif);
  const logits = m.classes.map((_, c) => {
    let s = m.biais[c];
    for (const [i, x] of corps) s += m.coef[c][i] * x;
    for (const [i, x] of haut) s += m.coef[c][m.corps.n + i] * x;
    return s;
  });
  const max = Math.max(...logits);
  const exp = logits.map((l) => Math.exp(l - max));
  const somme = exp.reduce((a, b) => a + b, 0);
  const meilleur = exp.indexOf(Math.max(...exp));
  const score = exp[meilleur] / somme;
  return score >= seuil ? { categorie: m.classes[meilleur] as CategorieDocument, score: Math.round(score * 100) / 100 } : null;
}
