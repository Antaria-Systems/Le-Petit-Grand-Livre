import { site } from "@/lib/config";

/** Logo en couleurs fixes : les documents imprimés ne suivent pas le thème sombre. */
export function LogoDocument() {
  return (
    <svg viewBox="0 0 44 44" aria-hidden>
      <rect width="44" height="44" rx="6" fill="#1b3d8f" />
      <path d="M12 9h18.5a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2H12Z" fill="#fff" />
      <path d="M12 9v26" stroke="#0f255c" strokeWidth="2" />
      <path d="M15 16h14M15 21h14M15 26h14M15 31h9" stroke="#9fb3e0" strokeWidth="1.6" />
      <path d="M19 9v26" stroke="#d6434d" strokeWidth="1.6" />
    </svg>
  );
}

export function MarqueDocument() {
  const mots = site.nom.split(" ");
  const moitie = Math.ceil(mots.length / 2);
  return (
    <div className="pr-marque">
      <LogoDocument />
      <span>
        {mots.slice(0, moitie).join(" ")}
        <br />
        {mots.slice(moitie).join(" ")}
      </span>
    </div>
  );
}

/** Date du document, en toutes lettres, heure de Paris. */
export const dateDocument = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(d);
