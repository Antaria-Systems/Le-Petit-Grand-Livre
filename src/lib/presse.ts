/**
 * Contenus de l'espace presse, partagés par la page /presse et les documents imprimables
 * (communiqué, dossier de presse) : une seule source pour les textes, les chiffres et le contact.
 */
import { site } from "./config";
import { db } from "./db";
import { formatEntier } from "./format";

/** « Timéo KERJEAN » → « Timéo Kerjean » : l'usage de la presse. */
const nomUsuel = (nom: string) =>
  nom
    .trim()
    .split(/(\s+|-)/)
    .map((m) => (m.length > 1 && m === m.toUpperCase() && /\p{L}/u.test(m) ? m[0] + m.slice(1).toLowerCase() : m))
    .join("");

/** Contact presse : président de l'association (DIRECTEUR_PUBLICATION), adresse et téléphone de l'association. */
export function contactPresse() {
  const [nom, ...fonction] = site.directeurPublication.split(",");
  return {
    nom: nomUsuel(nom ?? ""),
    fonction: fonction.join(",").trim(),
    email: site.asso.emailPresse || site.asso.email,
    telephone: site.asso.telephone,
    delai: "Réponse sous 24 h",
    modalites: "Interviews par téléphone ou en audio. Pas de photo ni de vidéo du fondateur.",
  };
}

/** Chiffres clés lus en base. */
export async function chiffresPresse() {
  const [communes, departements, nbDocuments, communesAvecDocuments, nbDemandes, nbChantiers, exercices] = await Promise.all([
    db.commune.aggregate({ where: { departement: { actif: true } }, _count: true, _sum: { population: true } }),
    db.departement.findMany({ where: { actif: true }, select: { code: true, nom: true }, orderBy: { code: "asc" } }),
    db.document.count({ where: { statut: "PUBLIE" } }),
    db.commune.count({ where: { documents: { some: { statut: "PUBLIE" } } } }),
    db.demande.count({ where: { statut: { not: "BROUILLON" } } }),
    db.operation.count(),
    db.agregatFinancier.aggregate({ _min: { exercice: true }, _max: { exercice: true } }),
  ]);
  return {
    communes: communes._count,
    habitants: communes._sum.population ?? 0,
    departements,
    documents: nbDocuments,
    communesAvecDocuments,
    demandes: nbDemandes,
    chantiers: nbChantiers,
    premierExercice: exercices._min.exercice,
    dernierExercice: exercices._max.exercice,
    le: new Date(),
  };
}

export type ChiffresPresse = Awaited<ReturnType<typeof chiffresPresse>>;

/** Libellé du territoire couvert : « l'Aude », ou « 2 départements ». */
export function territoire(c: ChiffresPresse): string {
  if (c.departements.length === 1) return c.departements[0].nom === "Aude" ? "l'Aude" : c.departements[0].nom;
  return `${c.departements.length} départements`;
}

/** Chiffres clés, dans l'ordre où la presse les cite. */
export function listeChiffres(c: ChiffresPresse) {
  return [
    { valeur: formatEntier(c.communes), libelle: "communes couvertes" },
    { valeur: formatEntier(c.habitants), libelle: "habitants" },
    ...(c.premierExercice ? [{ valeur: `${c.premierExercice}-${c.dernierExercice}`, libelle: "comptes publiés par l'OFGL" }] : []),
    { valeur: formatEntier(c.demandes), libelle: "demandes adressées aux mairies" },
    { valeur: formatEntier(c.documents), libelle: "documents de mairies publiés" },
    { valeur: formatEntier(c.chantiers), libelle: "chantiers de travaux reconstitués" },
  ];
}

/** Présentations prêtes à reprendre, de longueurs différentes. */
export function presentations(c: ChiffresPresse) {
  const lieu = territoire(c);
  return {
    phrase: `${site.nom} rend lisibles les finances de chaque commune de ${lieu} : budget, dette, travaux et documents obtenus auprès des mairies.`,
    court: `${site.nom} est une plateforme gratuite et indépendante qui présente, pour chacune des ${formatEntier(c.communes)} communes de ${lieu}, le budget, la dette et les travaux, avec les documents obtenus auprès des mairies. Elle est éditée par l'association ${site.asso.nom}.`,
    long: `${site.nom} rassemble, commune par commune, les comptes publiés par l'Observatoire des finances et de la gestion publique locales (OFGL) et les documents obtenus auprès des mairies au titre du droit d'accès aux documents administratifs : budgets, délibérations, factures. Chaque fiche résume le budget en langage courant, le compare aux communes de même taille, présente les indemnités des élus par fonction et reconstitue les chantiers à partir des pièces. Les données personnelles sont masquées avant publication. La plateforme couvre les ${formatEntier(c.communes)} communes de ${lieu} et s'étendra département par département. Elle est gratuite, sans publicité, et éditée par l'association ${site.asso.nom}, basée à Lavalette (Aude). Son code est libre (AGPL-3.0) et ses données sont publiées sous Licence Ouverte 2.0.`,
  };
}

/** Dates clés du projet (faits datés : demandes, publications, déclaration de l'association). */
export const DATES_CLES = [
  { date: "21 août 2026", fait: "Première demande de documents adressée à une mairie de l'Aude, celle de Lavalette." },
  { date: "24 septembre 2026", fait: "Déclaration de l'association Antaria Systems à la préfecture de l'Aude." },
  { date: "20 novembre 2026", fait: "Premiers documents publiés, après occultation des données personnelles." },
  { date: "Novembre 2026", fait: "Mise en ligne : les 433 communes de l'Aude, comptes 2018-2025." },
  { date: "23 novembre 2026", fait: "Sept nouvelles demandes envoyées à des mairies de l'Aude." },
  { date: "27 novembre 2026", fait: "Plateforme référencée comme réutilisation des données publiques sur data.gouv.fr." },
];

/** Questions que posent les journalistes, avec des réponses factuelles. */
export const QUESTIONS = [
  {
    question: "D'où viennent les chiffres ?",
    reponse:
      "Des comptes des communes publiés en open data par l'OFGL, calculés à partir des comptes tenus par la Direction générale des finances publiques (DGFiP). Chaque fiche indique sa source et permet de télécharger les données.",
  },
  {
    question: "Est-il légal de publier ces documents ?",
    reponse:
      "Oui. L'article L.311-1 du code des relations entre le public et l'administration (CRPA) donne à toute personne le droit d'obtenir les documents administratifs, et leur réutilisation est libre. En cas de refus, la Commission d'accès aux documents administratifs (CADA) peut être saisie.",
  },
  {
    question: "Et les données personnelles ?",
    reponse:
      "Les coordonnées personnelles, données bancaires et signatures sont masquées avant publication, puis chaque document est vérifié à la main. Les indemnités et frais des élus sont présentés par fonction (maire, adjoints), jamais nominativement.",
  },
  {
    question: "La plateforme juge-t-elle la gestion des communes ?",
    reponse:
      "Non. Elle présente des faits chiffrés et leurs sources, et compare chaque commune à la médiane des communes de même taille, sans commentaire sur les choix des élus.",
  },
  {
    question: "Comment sont sollicitées les mairies ?",
    reponse:
      "Par une seule demande groupée par commune et par an, pour ne pas surcharger les secrétariats. Une mairie peut signaler une erreur : elle est corrigée, ou le document retiré.",
  },
  {
    question: "Qui est derrière le projet ?",
    reponse:
      "L'association Antaria Systems, basée à Lavalette (Aude). La plateforme est conçue et développée par son président, lycéen. Elle n'est rattachée ni à l'État, ni à une collectivité, ni à un parti.",
  },
  {
    question: "Comment est-elle financée ?",
    reponse: "Par l'association, sur ses propres moyens : pas de publicité, pas d'actionnaires. Le site est hébergé sur le serveur de l'association, en Europe.",
  },
];

/** Communes à citer en exemple : celle qui a le plus de documents, puis les plus peuplées. */
export async function exemplesFiches() {
  const [avecDocuments, peuplees] = await Promise.all([
    db.commune.findMany({
      where: { departement: { actif: true }, documents: { some: { statut: "PUBLIE" } } },
      orderBy: { documents: { _count: "desc" } },
      take: 2,
      select: { nom: true, slug: true, population: true, _count: { select: { documents: { where: { statut: "PUBLIE" } } } } },
    }),
    db.commune.findMany({
      where: { departement: { actif: true }, population: { not: null } },
      orderBy: { population: "desc" },
      take: 4,
      select: { nom: true, slug: true, population: true },
    }),
  ]);
  const vus = new Set(avecDocuments.map((c) => c.slug));
  return [
    ...avecDocuments.map((c) => ({ ...c, precision: `${formatEntier(c._count.documents)} documents de la mairie, chantiers reconstitués` })),
    ...peuplees.filter((c) => !vus.has(c.slug)).map((c) => ({ ...c, precision: "comptes et comparaison avec les villes de même taille" })),
  ].slice(0, 5);
}

/** Mention à reprendre sous une donnée ou un visuel tiré de la plateforme. */
export const CREDIT = `Source : ${site.nom} (${site.url.replace(/^https?:\/\//, "")}), d'après les comptes de l'OFGL`;
