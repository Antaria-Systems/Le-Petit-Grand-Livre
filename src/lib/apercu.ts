/**
 * Consultation à la volée d'une commune de France, couverte ou non, pour l'administration :
 * tout est lu en direct sur les API publiques (geo.api.gouv.fr, OFGL, Annuaire de l'administration)
 * et RIEN n'est écrit en base. Seules les médianes nationales par strate, déjà importées, sont relues.
 */
import { db } from "./db";
import type { FinancesCommune } from "./finances";
import {
  agregerOfgl,
  ANNUAIRE,
  CHAMPS_ANNUAIRE,
  CHAMPS_OFGL,
  coordonneesMairie,
  GEO,
  JEU_ANNUAIRE,
  JEU_OFGL,
  OFGL,
  type LigneAnnuaire,
  type LigneOfgl,
} from "./imports";
import { getJson, odsExport } from "./imports/http";
import { requeteRecherche } from "./recherche";
import { normaliser } from "./texte";

const DELAI = 20_000;
export const CODE_INSEE = /^\d[\dAB]\d{3}$/;

type CommuneGeo = {
  code: string;
  nom: string;
  population?: number;
  codesPostaux?: string[];
  siren?: string;
  departement?: { code: string; nom: string };
  region?: { code: string; nom: string };
  epci?: { code: string; nom: string };
};

export type ResultatFrance = {
  code: string;
  nom: string;
  codesPostaux: string[];
  population: number | null;
  departement: { code: string; nom: string } | null;
  /** Fiche existante sur le site (département couvert). */
  couverte: { slug: string } | null;
};

/** Fiches existantes parmi des codes Insee (communes des départements couverts). */
async function fichesExistantes(codes: string[]): Promise<Map<string, string>> {
  if (!codes.length) return new Map();
  const c = await db.commune.findMany({ where: { code: { in: codes }, departement: { actif: true } }, select: { code: true, slug: true } });
  return new Map(c.map((x) => [x.code, x.slug]));
}

/** Recherche dans toutes les communes de France : nom, code postal ou code Insee. */
export async function chercherCommunesFrance(brut: string): Promise<ResultatFrance[]> {
  const q = brut.trim().slice(0, 80);
  if (q.length < 2) return [];
  const champs = "fields=nom,code,codesPostaux,population,departement";
  const compact = q.replace(/\s/g, "").toUpperCase();
  let communes: CommuneGeo[];
  if (/^\d{5}$/.test(compact) || CODE_INSEE.test(compact)) {
    // Code postal ou code Insee : les deux sont essayés (« 11000 » n'est pas un code Insee, « 11199 » n'est pas un code postal).
    const [parCp, parCode] = await Promise.all([
      /^\d{5}$/.test(compact) ? getJson<CommuneGeo[]>(`${GEO}/communes?codePostal=${compact}&${champs}`, 2, DELAI) : Promise.resolve([]),
      getJson<CommuneGeo[]>(`${GEO}/communes?code=${compact}&${champs}`, 2, DELAI),
    ]);
    communes = [...parCode, ...parCp.filter((c) => !parCode.some((d) => d.code === c.code)).sort((a, b) => (b.population ?? 0) - (a.population ?? 0))];
  } else {
    // « St » / « Ste » développés comme dans la recherche du site ; geo.api classe par pertinence et population.
    const requete = requeteRecherche(q);
    communes = await getJson<CommuneGeo[]>(`${GEO}/communes?nom=${encodeURIComponent(requete)}&${champs}&boost=population&limit=20`, 2, DELAI);
    // Nom exact d'abord (homonymes : « Lavalette »), l'ordre de geo.api ensuite.
    communes.sort((a, b) => Number(normaliser(b.nom) === requete) - Number(normaliser(a.nom) === requete));
  }
  const fiches = await fichesExistantes(communes.map((c) => c.code));
  return communes.map((c) => ({
    code: c.code,
    nom: c.nom,
    codesPostaux: c.codesPostaux ?? [],
    population: c.population ?? null,
    departement: c.departement ?? null,
    couverte: fiches.has(c.code) ? { slug: fiches.get(c.code)! } : null,
  }));
}

export type ApercuCommune = {
  code: string;
  nom: string;
  siren: string | null;
  population: number | null;
  populationTotale: number | null;
  codesPostaux: string[];
  departement: { code: string; nom: string; actif: boolean } | null;
  region: { code: string; nom: string } | null;
  epciNom: string | null;
  strate: number | null;
  /** Commune nouvelle : budgets principaux des communes fusionnées cumulés par l'OFGL. */
  communeNouvelle: boolean;
  mairie: ReturnType<typeof coordonneesMairie> | null;
  /** Budget principal uniquement, comme sur les fiches. */
  finances: FinancesCommune;
  nbAgregatsAnnexes: number;
  couverte: { slug: string } | null;
  lueLe: Date;
};

async function chargerApercu(code: string): Promise<ApercuCommune | null> {
  const res = await fetch(`${GEO}/communes/${code}?fields=nom,code,population,codesPostaux,siren,departement,region,epci`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(DELAI),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`geo.api.gouv.fr : ${res.status} ${res.statusText}`);
  const geo = (await res.json()) as CommuneGeo;

  const [lignes, annuaire, departement, fiches] = await Promise.all([
    getJson<LigneOfgl[]>(odsExport(OFGL, JEU_OFGL, { where: `com_code='${code}'`, select: CHAMPS_OFGL }), 2, DELAI),
    // L'annuaire est un complément : son indisponibilité n'empêche pas l'aperçu.
    getJson<LigneAnnuaire[]>(
      odsExport(ANNUAIRE, JEU_ANNUAIRE, { where: `code_insee_commune='${code}' and pivot like 'mairie'`, select: CHAMPS_ANNUAIRE, limit: "5" }),
      2,
      DELAI,
    ).catch(() => null),
    geo.departement ? db.departement.findUnique({ where: { code: geo.departement.code }, select: { actif: true } }) : null,
    fichesExistantes([code]),
  ]);

  const { donnees, communes, nouvelles } = agregerOfgl(lignes, (c) => c === code);
  const parExercice: FinancesCommune["parExercice"] = new Map();
  let nbAgregatsAnnexes = 0;
  for (const d of donnees) {
    if (d.typeBudget !== "Budget principal") {
      nbAgregatsAnnexes++;
      continue;
    }
    if (!parExercice.has(d.exercice)) parExercice.set(d.exercice, new Map());
    parExercice.get(d.exercice)!.set(d.agregat, { montant: d.montant, parHabitant: d.parHabitant });
  }
  const info = communes.get(code);
  // Première fiche « mairie », comme à l'import d'un département.
  const mairie = annuaire?.length ? coordonneesMairie(annuaire[0]) : null;

  return {
    code,
    nom: geo.nom,
    siren: geo.siren ?? null,
    population: geo.population ?? null,
    populationTotale: info?.populationTotale ?? null,
    codesPostaux: geo.codesPostaux ?? [],
    departement: geo.departement ? { ...geo.departement, actif: departement?.actif ?? false } : null,
    region: geo.region ?? null,
    epciNom: info?.epciNom ?? geo.epci?.nom ?? null,
    strate: info?.strate ?? null,
    communeNouvelle: nouvelles.has(code),
    mairie: mairie && Object.values(mairie).some(Boolean) ? mairie : null,
    finances: { exercices: [...parExercice.keys()].sort((a, b) => a - b), parExercice },
    nbAgregatsAnnexes,
    couverte: fiches.has(code) ? { slug: fiches.get(code)! } : null,
    lueLe: new Date(),
  };
}

/*
 * Mémoire courte (30 min, 40 communes) : revenir sur un aperçu ou changer d'exercice ne relance pas
 * les API. Uniquement en mémoire du processus : rien n'est écrit sur disque ni en base.
 */
const memoire = new Map<string, { le: number; apercu: Promise<ApercuCommune | null> }>();
const DUREE = 30 * 60_000;

export function apercuCommune(brut: string, { rafraichir = false } = {}): Promise<ApercuCommune | null> {
  const code = brut.toUpperCase();
  if (!CODE_INSEE.test(code)) return Promise.resolve(null);
  const m = memoire.get(code);
  if (m && !rafraichir && Date.now() - m.le < DUREE) return m.apercu;
  const apercu = chargerApercu(code);
  memoire.delete(code);
  memoire.set(code, { le: Date.now(), apercu });
  apercu.catch(() => memoire.delete(code)); // une erreur n'est pas gardée en mémoire
  while (memoire.size > 40) memoire.delete(memoire.keys().next().value!);
  return apercu;
}
