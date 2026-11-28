import { site } from "@/lib/config";
import { db } from "@/lib/db";
import { A } from "@/lib/finances";

const COLONNES = [
  ["depenses_totales_euros", A.depensesTotales, "montant"],
  ["depenses_totales_par_habitant", A.depensesTotales, "parHabitant"],
  ["recettes_fonctionnement_euros", A.recettesFonct, "montant"],
  ["depenses_fonctionnement_euros", A.depensesFonct, "montant"],
  ["epargne_brute_euros", A.epargneBrute, "montant"],
  ["depenses_equipement_euros", A.depensesEquipement, "montant"],
  ["depenses_equipement_par_habitant", A.depensesEquipement, "parHabitant"],
  ["encours_dette_euros", A.encoursDette, "montant"],
  ["encours_dette_par_habitant", A.encoursDette, "parHabitant"],
  ["impots_locaux_euros", A.impotsLocaux, "montant"],
  ["impots_locaux_par_habitant", A.impotsLocaux, "parHabitant"],
  ["dotation_globale_fonctionnement_euros", A.dgf, "montant"],
] as const;

/**
 * Indicateurs clés de toutes les communes d'un département couvert, une ligne par commune
 * (budget principal, dernier exercice publié pour chacune). Pour les journalistes et les
 * réutilisateurs : classements, cartes, comparaisons. Licence Ouverte, source OFGL.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const dep = await db.departement.findUnique({ where: { code }, select: { code: true, nom: true, actif: true } });
  if (!dep || !dep.actif) return new Response("Département non couvert", { status: 404 });

  const [communes, agregats, documents, importe] = await Promise.all([
    db.commune.findMany({
      where: { departementCode: code },
      orderBy: { nomRecherche: "asc" },
      select: { code: true, nom: true, slug: true, codesPostaux: true, population: true, epciNom: true },
    }),
    db.agregatFinancier.findMany({
      where: { commune: { departementCode: code }, typeBudget: "Budget principal", agregat: { in: [...new Set(COLONNES.map((c) => c[1]))] } },
      select: { communeCode: true, exercice: true, agregat: true, montant: true, parHabitant: true },
    }),
    db.document.groupBy({ by: ["communeCode"], where: { statut: "PUBLIE", commune: { departementCode: code } }, _count: true }),
    db.etat.findUnique({ where: { cle: `import:finances:${code}` } }),
  ]);

  // Dernier exercice publié de chaque commune, et ses agrégats.
  const parCommune = new Map<string, { exercice: number; valeurs: Map<string, { montant: number; parHabitant: number | null }> }>();
  for (const a of agregats) {
    const c = parCommune.get(a.communeCode);
    if (!c || a.exercice > c.exercice) parCommune.set(a.communeCode, { exercice: a.exercice, valeurs: new Map([[a.agregat, a]]) });
    else if (a.exercice === c.exercice) c.valeurs.set(a.agregat, a);
  }
  const nbDocuments = new Map(documents.map((d) => [d.communeCode, d._count]));

  const echapper = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const nombre = (x: number | null | undefined) => (x === null || x === undefined ? "" : (Math.abs(x) < 0.005 ? 0 : x).toFixed(2));
  const miseAJour = importe ? importe.valeur.slice(0, 10) : "";
  const csv = [
    [
      "code_insee",
      "commune",
      "codes_postaux",
      "population",
      "intercommunalite",
      "exercice",
      ...COLONNES.map((c) => c[0]),
      "capacite_desendettement_annees",
      "documents_publies",
      "fiche",
      "source",
      "licence",
      "mise_a_jour",
    ].join(";"),
    ...communes.map((c) => {
      const f = parCommune.get(c.code);
      const v = (agregat: string, champ: "montant" | "parHabitant") => f?.valeurs.get(agregat)?.[champ];
      const eb = v(A.epargneBrute, "montant");
      const dette = v(A.encoursDette, "montant");
      return [
        c.code,
        c.nom,
        c.codesPostaux.join(" "),
        c.population ?? "",
        c.epciNom ?? "",
        f?.exercice ?? "",
        ...COLONNES.map(([, agregat, champ]) => nombre(v(agregat, champ))),
        eb && eb > 0 && dette !== undefined && dette !== null ? (dette / eb).toFixed(1) : "",
        nbDocuments.get(c.code) ?? 0,
        `${site.url}/communes/${c.slug}`,
        "OFGL (data.ofgl.fr), comptes DGFiP, budget principal",
        "Licence Ouverte 2.0",
        miseAJour,
      ]
        .map((x) => echapper(String(x)))
        .join(";");
    }),
  ].join("\n");

  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="communes-${dep.code}-${dep.nom.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")}-indicateurs.csv"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
