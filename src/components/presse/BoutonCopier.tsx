"use client";

import { useEffect, useState } from "react";

/** Copie un texte dans le presse-papiers ; sans l'API (page non sécurisée, ancien navigateur), le bouton n'apparaît pas. */
export function BoutonCopier({ texte, libelle = "Copier" }: { texte: string; libelle?: string }) {
  const [etat, setEtat] = useState<"repos" | "copie" | "echec">("repos");
  const [disponible, setDisponible] = useState(true);
  // Vérifié après l'hydratation : le rendu serveur ne connaît pas le navigateur.
  useEffect(() => {
    if (!navigator.clipboard) setDisponible(false);
  }, []);
  if (!disponible) return null;
  return (
    <button
      type="button"
      className="bouton bouton-copier"
      onClick={() =>
        navigator.clipboard.writeText(texte).then(
          () => setEtat("copie"),
          () => setEtat("echec"),
        )
      }
      onBlur={() => setEtat("repos")}
    >
      {etat === "copie" ? "Copié" : etat === "echec" ? "Copie impossible" : libelle}
      <span className="sr-only" aria-live="polite">
        {etat === "copie" ? " : texte copié dans le presse-papiers" : ""}
      </span>
    </button>
  );
}
