/** Configuration publique de la plateforme, lue depuis l'environnement. */
export const site = {
  nom: process.env.SITE_NAME ?? "Plateforme",
  url: process.env.SITE_URL ?? "http://localhost:3000",
  asso: {
    nom: process.env.ASSO_NOM ?? "",
    rna: process.env.ASSO_RNA ?? "",
    siren: process.env.ASSO_SIREN ?? "",
    adresse: process.env.ASSO_ADRESSE ?? "",
    email: process.env.ASSO_EMAIL ?? "",
    telephone: process.env.ASSO_TELEPHONE ?? "",
    /** Site de l'association (lien en pied de page, données structurées). */
    site: process.env.ASSO_SITE ?? "",
    /** Contact des journalistes (page Presse) ; à défaut, l'adresse de contact. */
    emailPresse: process.env.ASSO_EMAIL_PRESSE ?? "",
  },
  /** Dépôt public du code source (licence AGPL) : lien affiché en pied de page s'il est renseigné. */
  codeSource: process.env.SOURCE_URL ?? "",
  directeurPublication: process.env.DIRECTEUR_PUBLICATION ?? "",
  hebergeur: process.env.HEBERGEUR ?? "",
};

export function departementsActifs(): string[] {
  return (process.env.DEPARTEMENTS_ACTIFS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
