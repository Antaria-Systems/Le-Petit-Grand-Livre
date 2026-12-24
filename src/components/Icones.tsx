type P = { taille?: number; className?: string };
const base = (t: number) => ({ width: t, height: t, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true });

/**
 * Logo : une page de grand livre comptable, réglée de lignes bleues avec sa marge rouge.
 * Les couleurs suivent le thème (variables --brand, --rouge).
 */
export const LogoRegistre = ({ taille = 44, className }: P) => (
  <svg width={taille} height={taille} viewBox="0 0 44 44" aria-hidden className={className ?? "logo-registre"}>
    <rect width="44" height="44" rx="6" className="logo-fond" />
    <path d="M12 9h18.5a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2H12Z" className="logo-page" />
    <path d="M12 9v26" className="logo-dos" />
    <path d="M15 16h14M15 21h14M15 26h14M15 31h9" className="logo-lignes" />
    <path d="M19 9v26" className="logo-marge" />
  </svg>
);

/** Ancienne icône (livre ouvert), conservée pour les usages compacts. */
export const IconeLogo = ({ taille = 18 }: P) => (
  <svg {...base(taille)} strokeWidth={2}>
    <path d="M12 6.5C10.2 5.2 7.6 4.6 4 4.6v13.2c3.6 0 6.2.6 8 1.9 1.8-1.3 4.4-1.9 8-1.9V4.6c-3.6 0-6.2.6-8 1.9Z" />
    <path d="M12 6.5v13.2" />
  </svg>
);
export const IconeRecherche = ({ taille = 18, className }: P) => (
  <svg {...base(taille)} className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
export const IconeLune = ({ taille = 18 }: P) => (
  <svg {...base(taille)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </svg>
);
export const IconeSoleil = ({ taille = 18 }: P) => (
  <svg {...base(taille)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
export const IconeDocument = ({ taille = 18 }: P) => (
  <svg {...base(taille)}>
    <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </svg>
);
export const IconeMenu = ({ taille = 20 }: P) => (
  <svg {...base(taille)}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);
export const IconeFermer = ({ taille = 20 }: P) => (
  <svg {...base(taille)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconeFleche = ({ taille = 20, className }: P) => (
  <svg {...base(taille)} className={className}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const IconeExterne = ({ taille = 14, className }: P) => (
  <svg {...base(taille)} className={className}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
export const IconeInfo = ({ taille = 18, className }: P) => (
  <svg {...base(taille)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5v.5" />
  </svg>
);
export const IconeTelecharger = ({ taille = 16, className }: P) => (
  <svg {...base(taille)} className={className}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
);
export const IconeCourrier = ({ taille = 18, className }: P) => (
  <svg {...base(taille)} className={className}>
    <rect x="3" y="5" width="18" height="14" rx="1.5" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

/*
 * Pictogrammes (64 px) : trait de la couleur de marque, un détail en rouge registre.
 * Dessinés pour la plateforme, purement décoratifs.
 */
const picto = { width: 64, height: 64, viewBox: "0 0 64 64", fill: "none", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, className: "picto" };

/** Des données publiques mises en forme : un registre et un graphique en barres. */
export const PictoDonnees = () => (
  <svg {...picto}>
    <rect x="10" y="8" width="36" height="46" rx="2" className="picto-fond" />
    <path d="M10 8h36v46H10z" className="picto-trait" />
    <path d="M17 8v46" className="picto-accent" />
    <path d="M23 44V34M30 44V26M37 44V30" className="picto-trait" strokeWidth={4} />
    <path d="M22 18h17" className="picto-trait" />
    <circle cx="48" cy="46" r="9" className="picto-fond-blanc picto-trait" />
    <path d="m54.5 52.5 4 4" className="picto-trait" strokeWidth={3} />
  </svg>
);

/** Une demande écrite à la mairie. */
export const PictoCourrier = () => (
  <svg {...picto}>
    <path d="M16 10h26l8 8v20H16z" className="picto-fond picto-trait" />
    <path d="M42 10v8h8" className="picto-trait" />
    <path d="M22 20h12M22 26h20M22 32h16" className="picto-trait" />
    <rect x="8" y="34" width="44" height="22" rx="2" className="picto-fond-blanc picto-trait" />
    <path d="m9 36 21 14 21-14" className="picto-trait" />
    <circle cx="52" cy="36" r="6" className="picto-pastille" />
  </svg>
);

/** Un document dont les mentions protégées sont masquées. */
export const PictoOccultation = () => (
  <svg {...picto}>
    <path d="M12 8h28l10 10v38H12z" className="picto-fond picto-trait" />
    <path d="M40 8v10h10" className="picto-trait" />
    <path d="M18 24h14" className="picto-trait" />
    <path d="M18 31h26" className="picto-masque" strokeWidth={5} />
    <path d="M18 39h10" className="picto-trait" />
    <path d="M32 39h12" className="picto-masque" strokeWidth={5} />
    <path d="M18 47h20" className="picto-trait" />
    <path d="M36 44c4 1 8 0 12-3" className="picto-accent" />
  </svg>
);

/*
 * Bibliothèque de pictogrammes de titre (24 px, trait). Chaque nom correspond à un sujet ;
 * `Ico` les affiche dans une pastille aux couleurs de la marque. Purement décoratifs.
 */
const FORMES = {
  livre: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v15H5.5A1.5 1.5 0 0 0 4 20.5Z" /><path d="M4 20.5A1.5 1.5 0 0 0 5.5 22H19v-3" /><path d="M9 8h6" /></>,
  calcul: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8 12h2M12 12h2M16 12h.01M8 16h2M12 16h2M16 16h.01" /></>,
  balance: <><path d="M12 4v16M7 20h10M5 7h14" /><path d="m5 7-3 7a3.5 3.5 0 0 0 6 0Zm14 0-3 7a3.5 3.5 0 0 0 6 0Z" /></>,
  masque: <><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" /><circle cx="12" cy="12" r="2.8" /><path d="M4 4l16 16" /></>,
  alerte: <><path d="M12 3.5 2.8 19.5h18.4Z" /><path d="M12 10v4.5M12 17.2v.1" /></>,
  liste: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" strokeWidth={3} /></>,
  courrier: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  serveur: <><rect x="3" y="4" width="18" height="7" rx="1.5" /><rect x="3" y="13" width="18" height="7" rx="1.5" /><path d="M7 7.5h.01M7 16.5h.01" strokeWidth={3} /></>,
  batiment: <><path d="M3 21h18M5 21V10l7-5 7 5v11" /><path d="M9 21v-5h6v5M9 11h.01M15 11h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.1" /></>,
  licence: <><circle cx="12" cy="12" r="9" /><path d="M14.8 9.5a3.5 3.5 0 1 0 0 5" /></>,
  bouclier: <><path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  cookie: <><path d="M21 12a9 9 0 1 1-9-9 3.5 3.5 0 0 0 4 4 3 3 0 0 0 5 5Z" /><path d="M8.5 11h.01M12 16h.01M15.5 14h.01M9 15.5h.01" strokeWidth={2.5} /></>,
  message: <><path d="M4 4h16v12H8l-4 4Z" /><path d="M8 9h8M8 12h5" /></>,
  telecharger: <><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></>,
  etoile: <><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" /></>,
  graphique: <><path d="M4 20V4M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-6" strokeWidth={3} /></>,
  calendrier: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  question: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.1" /></>,
  camera: <><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4Z" /><circle cx="12" cy="13.5" r="3.5" /></>,
  citation: <><path d="M10 7H6a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3v1a3 3 0 0 1-3 3M19 7h-4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3v1a3 3 0 0 1-3 3" /></>,
  megaphone: <><path d="M4 10v4h3l8 4V6L7 10Z" /><path d="M19 9a4 4 0 0 1 0 6M8 14l1 5h3l-1-4" /></>,
  cadenas: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2" /></>,
  carte: <><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></>,
  euro: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5a4.5 4.5 0 1 0 0 7M7.5 11h6M7.5 13.5h6" /></>,
  personnes: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M16 5a3.2 3.2 0 0 1 0 6.2M18 14.5A6 6 0 0 1 21 20" /></>,
  marteau: <><path d="m14 6 4 4M4 20l8-8" /><path d="m12 4 8 8-3 3-8-8Z" /></>,
  boussole: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5Z" /></>,
  fichier: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  code: <><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" /></>,
  recherche: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  maison: <><path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-5h4v5" /></>,
  livreOuvert: <><path d="M12 6.5C10.2 5.2 7.6 4.6 4 4.6v13.2c3.6 0 6.2.6 8 1.9 1.8-1.3 4.4-1.9 8-1.9V4.6c-3.6 0-6.2.6-8 1.9Z" /><path d="M12 6.5v13.2" /></>,
  coche: <><circle cx="12" cy="12" r="9" /><path d="m8 12.2 2.8 2.8L16 9.5" /></>,
  horloge: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  lien: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  dette: <><path d="M3 7h18v12H3Z" /><path d="M3 11h18M7 15h3" /></>,
  pousse: <><path d="M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6ZM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5Z" /></>,
  rouage: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></>,
} satisfies Record<string, React.ReactNode>;

export type NomIco = keyof typeof FORMES;

/** Pictogramme dans une pastille ronde (à placer au début d'un titre, d'un bouton ou d'une carte). */
export const Ico = ({ nom, taille = 20, className }: { nom: NomIco; taille?: number; className?: string }) => (
  <span className={className ? `ico ${className}` : "ico"} aria-hidden="true">
    <svg {...base(taille)} strokeWidth={1.8}>{FORMES[nom]}</svg>
  </span>
);

/** Pictogramme nu (sans pastille), pour boutons et liens. */
export const IcoNu = ({ nom, taille = 16, className }: { nom: NomIco; taille?: number; className?: string }) => (
  <svg {...base(taille)} strokeWidth={2} className={className ? `ico-nu ${className}` : "ico-nu"}>{FORMES[nom]}</svg>
);
