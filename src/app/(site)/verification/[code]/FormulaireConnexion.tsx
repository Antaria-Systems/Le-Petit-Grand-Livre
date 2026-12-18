"use client";

import { useActionState } from "react";
import { type EtatConnexion, seConnecter } from "./actions";

export function FormulaireConnexion({ code }: { code: string }) {
  const [etat, executer, enCours] = useActionState(seConnecter.bind(null, code), null as EtatConnexion);
  return (
    <form action={executer} className="formulaire-mairie">
      <label className="champ">
        <span>Code d&apos;accès</span>
        <input name="mdp" type="password" autoComplete="off" required placeholder="XXXX-XXXX-XXXX-XXXX" />
      </label>
      {etat?.erreur && (
        <p className="badge badge-alerte" role="alert">
          {etat.erreur}
        </p>
      )}
      <button type="submit" className="bouton bouton-principal" disabled={enCours}>
        {enCours ? "Vérification…" : "Accéder aux documents"}
      </button>
    </form>
  );
}
