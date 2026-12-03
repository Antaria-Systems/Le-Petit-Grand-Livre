/**
 * Imports open data d'un département : communes et carte (geo.api.gouv.fr), finances (OFGL),
 * coordonnées des mairies (annuaire service-public). Utilisés par les scripts et par le worker.
 */
import { projeterDepartement, type Geometrie } from "../carte";
import { departementsActifs } from "../config";
import { db } from "../db";
import { normaliser, slugCommune } from "../texte";
import { getJson, odsExport } from "./http";

export type Journal = (ligne: string) => void | Promise<void>;

export const GEO = "https://geo.api.gouv.fr";
export const OFGL = "https://data.ofgl.fr";
export const ANNUAIRE = "https://api-lannuaire.service-public.fr";
export const JEU_OFGL = "ofgl-base-communes";
export const JEU_ANNUAIRE = "api-lannuaire-administration";

/** Départements couverts : ceux activés en base, plus ceux de DEPARTEMENTS_ACTIFS. */
export async function codesDepartementsActifs(): Promise<string[]> {
  const enBase = (await db.departement.findMany({ where: { actif: true }, select: { code: true } })).map((d) => d.code);
  return [...new Set([...enBase, ...departementsActifs()])].sort();
}

export async function importerReferentiel(log: Journal) {
  const regions = await getJson<{ code: string; nom: string }[]>(`${GEO}/regions`);
  const departements = await getJson<{ code: string; nom: string; codeRegion: string }[]>(`${GEO}/departements`);
  const env = departementsActifs();
  for (const r of regions) await db.region.upsert({ where: { code: r.code }, create: r, update: { nom: r.nom } });
  for (const d of departements) {
    // Un département activé (en base ou par l'environnement) n'est jamais désactivé par un import.
    await db.departement.upsert({
      where: { code: d.code },
      create: { code: d.code, nom: d.nom, regionCode: d.codeRegion, actif: env.includes(d.code) },
      update: { nom: d.nom, regionCode: d.codeRegion, ...(env.includes(d.code) ? { actif: true } : {}) },
    });
  }
  await log(`${regions.length} régions, ${departements.length} départements`);
}

export async function importerCommunes(dep: string, log: Journal) {
  type C = { code: string; nom: string; population?: number; codesPostaux: string[]; siren?: string };
  const communes = await getJson<C[]>(`${GEO}/departements/${dep}/communes?fields=nom,code,population,codesPostaux,siren`);
  await db.$transaction(
    communes.map((c) => {
      const data = {
        nom: c.nom,
        nomRecherche: normaliser(c.nom),
        slug: slugCommune(c.nom, c.code),
        departementCode: dep,
        population: c.population ?? null,
        codesPostaux: c.codesPostaux,
        siren: c.siren ?? null,
      };
      return db.commune.upsert({ where: { code: c.code }, create: { code: c.code, ...data }, update: data });
    }),
  );
  await log(`Département ${dep} : ${communes.length} communes`);

  const geo = await getJson<{ features: { properties: { code: string }; geometry: Geometrie }[] }>(
    `${GEO}/departements/${dep}/communes?fields=code,contour&format=geojson&geometry=contour`,
  );
  const { viewBox, chemins } = projeterDepartement(new Map(geo.features.map((f) => [f.properties.code, f.geometry])));
  await db.departement.update({ where: { code: dep }, data: { carteViewBox: viewBox } });
  await db.$transaction([...chemins].map(([code, d]) => db.commune.updateMany({ where: { code }, data: { cheminCarte: d } })));
  await log(`Département ${dep} : carte de situation (${chemins.size} contours)`);
}

export type LigneOfgl = {
  exer: string;
  com_code: string;
  agregat: string;
  type_de_budget: string;
  montant: number | null;
  euros_par_habitant: number | null;
  ptot: number | null;
  tranche_population: string | null;
  epci_name: string | null;
};
export const CHAMPS_OFGL = "exer,com_code,agregat,type_de_budget,montant,euros_par_habitant,ptot,tranche_population,epci_name";
const annee = (exer: string) => Number(exer.slice(0, 4));

/** Date du dernier import réussi (affichée sur les fiches : source et date de mise à jour, L.322-1 CRPA). */
async function noterImport(cle: string) {
  const valeur = new Date().toISOString();
  await db.etat.upsert({ where: { cle }, create: { cle, valeur }, update: { valeur } });
}

export type AgregatCalcule = { communeCode: string; exercice: number; agregat: string; typeBudget: string; montant: number; parHabitant: number | null };

/**
 * Lignes OFGL → agrégats par commune, exercice, agrégat et type de budget, plus la strate, l'EPCI et la
 * population totale du dernier exercice. Partagé par l'import d'un département et l'aperçu d'une commune.
 */
export function agregerOfgl(lignes: LigneOfgl[], retenue: (code: string) => boolean) {
  type Cumul = {
    communeCode: string;
    exercice: number;
    agregat: string;
    typeBudget: string;
    montant: number;
    ptot: number;
    nbLignes: number;
    parHabitantOfgl: number | null;
  };
  const cumul = new Map<string, Cumul>();
  const infos = new Map<string, { exercice: number; strate: number | null; epciNom: string | null }>();
  // Population totale du budget principal par commune et exercice (communes nouvelles : plusieurs lignes)
  const populations = new Map<string, Map<number, number>>();
  for (const l of lignes) {
    if (!retenue(l.com_code) || l.montant === null) continue;
    const exercice = annee(l.exer);
    const cle = `${l.com_code}|${exercice}|${l.agregat}|${l.type_de_budget}`;
    const principal = l.type_de_budget === "Budget principal";
    const e = cumul.get(cle);
    if (e) {
      // Plusieurs lignes pour une même clé :
      //  - budgets annexes d'une commune : même population, montants cumulés ;
      //  - commune nouvelle (budgets principaux des communes fusionnées) : montants ET populations cumulés.
      // Les euros par habitant ne s'additionnent jamais : ils sont recalculés (Σ montants / Σ populations).
      e.montant += l.montant;
      e.nbLignes++;
      if (principal) e.ptot += l.ptot ?? 0;
      else e.ptot = Math.max(e.ptot, l.ptot ?? 0);
    } else {
      cumul.set(cle, {
        communeCode: l.com_code,
        exercice,
        agregat: l.agregat,
        typeBudget: l.type_de_budget,
        montant: l.montant,
        ptot: l.ptot ?? 0,
        nbLignes: 1,
        parHabitantOfgl: l.euros_par_habitant,
      });
    }
    const info = infos.get(l.com_code);
    if (principal && (!info || info.exercice < exercice)) {
      infos.set(l.com_code, { exercice, strate: l.tranche_population === null ? null : Number(l.tranche_population), epciNom: l.epci_name });
    }
  }
  const donnees: AgregatCalcule[] = [...cumul.values()].map((c) => {
    const parHabitant = c.nbLignes === 1 ? c.parHabitantOfgl : c.ptot > 0 ? Math.round((c.montant / c.ptot) * 100) / 100 : null;
    if (c.typeBudget === "Budget principal" && c.ptot > 0) {
      if (!populations.has(c.communeCode)) populations.set(c.communeCode, new Map());
      const p = populations.get(c.communeCode)!;
      p.set(c.exercice, Math.max(p.get(c.exercice) ?? 0, c.ptot));
    }
    return { communeCode: c.communeCode, exercice: c.exercice, agregat: c.agregat, typeBudget: c.typeBudget, montant: c.montant, parHabitant };
  });
  const communes = new Map<string, { strate: number | null; epciNom: string | null; populationTotale: number | null }>();
  for (const [code, info] of infos) {
    const pops = populations.get(code);
    communes.set(code, { strate: info.strate, epciNom: info.epciNom, populationTotale: pops ? pops.get(Math.max(...pops.keys())) ?? null : null });
  }
  const nouvelles = new Set([...cumul.values()].filter((c) => c.typeBudget === "Budget principal" && c.nbLignes > 1).map((c) => c.communeCode));
  return { donnees, communes, nouvelles };
}

export async function importerFinances(dep: string, log: Journal) {
  const lignes = await getJson<LigneOfgl[]>(odsExport(OFGL, JEU_OFGL, { where: `dep_code='${dep}'`, select: CHAMPS_OFGL }));
  const connues = new Set((await db.commune.findMany({ where: { departementCode: dep }, select: { code: true } })).map((c) => c.code));
  const { donnees, communes, nouvelles } = agregerOfgl(lignes, (code) => connues.has(code));

  // Garde-fou : une réponse OFGL vide ou tronquée ne doit pas effacer les comptes publiés.
  const avant = await db.agregatFinancier.count({ where: { commune: { departementCode: dep } } });
  if (avant > 0 && donnees.length < avant * 0.5) {
    throw new Error(`Réponse OFGL anormalement réduite (${donnees.length} agrégats contre ${avant} en base) : import annulé, rien n'a été modifié.`);
  }
  await db.$transaction(
    async (tx) => {
      await tx.agregatFinancier.deleteMany({ where: { commune: { departementCode: dep } } });
      for (let i = 0; i < donnees.length; i += 5000) await tx.agregatFinancier.createMany({ data: donnees.slice(i, i + 5000) });
    },
    { timeout: 300_000, maxWait: 30_000 },
  );
  for (const [code, info] of communes) {
    await db.commune.update({ where: { code }, data: { strate: info.strate, epciNom: info.epciNom, populationTotale: info.populationTotale } });
  }
  await noterImport(`import:finances:${dep}`);
  await log(
    `Département ${dep} : ${donnees.length} agrégats financiers pour ${communes.size} communes` +
      (nouvelles.size ? ` (${nouvelles.size} commune(s) nouvelle(s) : montants par habitant recalculés)` : ""),
  );
}

export async function importerReferencesStrates(log: Journal) {
  type L = { exer: string; tranche_population: string; agregat: string; med: number | null; moy: number | null; n: number };
  const lignes = await getJson<L[]>(
    odsExport(OFGL, JEU_OFGL, {
      where: "type_de_budget='Budget principal' and euros_par_habitant is not null",
      select: "exer,tranche_population,agregat,median(euros_par_habitant) as med,avg(euros_par_habitant) as moy,count(*) as n",
      group_by: "exer,tranche_population,agregat",
    }),
  );
  const data = lignes
    .filter((l) => l.med !== null && l.moy !== null && l.tranche_population !== null)
    .map((l) => ({ exercice: annee(l.exer), strate: Number(l.tranche_population), agregat: l.agregat, medianeParHabitant: l.med!, moyenneParHabitant: l.moy!, nbCommunes: l.n }));
  const avant = await db.referenceStrate.count();
  if (avant > 0 && data.length < avant * 0.5) throw new Error(`Médianes OFGL anormalement réduites (${data.length} contre ${avant}) : non remplacées.`);
  await db.$transaction([db.referenceStrate.deleteMany(), db.referenceStrate.createMany({ data })]);
  await noterImport("import:references");
  await log(`Médianes nationales : ${data.length} références`);
}

/** Médianes à rafraîchir : absentes, ou en retard d'un exercice sur les comptes importés. */
async function referencesARafraichir(): Promise<boolean> {
  const [ref, agr] = await Promise.all([db.referenceStrate.aggregate({ _max: { exercice: true } }), db.agregatFinancier.aggregate({ _max: { exercice: true } })]);
  return ref._max.exercice === null || (agr._max.exercice !== null && ref._max.exercice < agr._max.exercice);
}

export type LigneAnnuaire = { code_insee_commune: string; adresse_courriel: string | null; telephone: string | null; adresse: string | null; site_internet: string | null };
export const CHAMPS_ANNUAIRE = "code_insee_commune,adresse_courriel,telephone,adresse,site_internet";

const premier = <T,>(json: string | null): T | null => {
  try {
    return json ? ((JSON.parse(json) as T[])[0] ?? null) : null;
  } catch {
    return null;
  }
};

/** Coordonnées d'une mairie telles que publiées par l'Annuaire de l'administration. */
export function coordonneesMairie(l: LigneAnnuaire) {
  const a = premier<Record<string, string>>(l.adresse);
  const site = premier<{ valeur: string }>(l.site_internet)?.valeur ?? null;
  return {
    email: l.adresse_courriel?.split(";")[0]?.trim() || null,
    telephone: premier<{ valeur: string }>(l.telephone)?.valeur ?? null,
    adresse: a
      ? [a.numero_voie, a.complement1, a.complement2, a.service_distribution, `${a.code_postal ?? ""} ${a.nom_commune ?? ""}`.trim()].filter((p) => p && p.trim()).join(", ") || null
      : null,
    // Seules les adresses http(s) sont reprises (jamais un lien « javascript: » ou autre).
    site: site && /^https?:\/\//i.test(site) ? site : null,
  };
}

export async function importerAnnuaire(dep: string, log: Journal) {
  const lignes = await getJson<LigneAnnuaire[]>(
    odsExport(ANNUAIRE, JEU_ANNUAIRE, { where: `startswith(code_insee_commune,'${dep}') and pivot like 'mairie'`, select: CHAMPS_ANNUAIRE }),
  );
  let maj = 0;
  for (const l of lignes) {
    // Les coordonnées saisies à la main dans l'admin priment : on ne complète que les champs vides.
    const c = await db.commune.findUnique({ where: { code: l.code_insee_commune }, select: { mairieEmail: true, mairieTelephone: true, mairieAdresse: true, mairieSite: true } });
    if (!c) continue;
    const m = coordonneesMairie(l);
    await db.commune.update({
      where: { code: l.code_insee_commune },
      data: {
        mairieEmail: c.mairieEmail ?? m.email,
        mairieTelephone: c.mairieTelephone ?? m.telephone,
        mairieAdresse: c.mairieAdresse ?? m.adresse,
        mairieSite: c.mairieSite ?? m.site,
      },
    });
    maj++;
  }
  await log(`Département ${dep} : coordonnées de ${maj} mairies`);
}

/** Import complet d'un département (activation depuis l'admin). */
export async function importerDepartement(dep: string, log: Journal) {
  await importerReferentiel(log);
  await db.departement.update({ where: { code: dep }, data: { actif: true } });
  await importerCommunes(dep, log);
  await importerFinances(dep, log);
  await importerAnnuaire(dep, log);
  if (await referencesARafraichir()) await importerReferencesStrates(log);
  await log(`Département ${dep} : import terminé`);
}
