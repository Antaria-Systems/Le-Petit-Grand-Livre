"use client";

import { useActionState } from "react";
import { annulerAlerte, confirmerAlerte, type EtatAlerte } from "./actions";

export function BoutonAlerte({ jeton, action, libelle }: { jeton: string; action: "confirmer" | "annuler"; libelle: string }) {
  const [etat, executer, enCours] = useActionState((_e: EtatAlerte) => (action === "confirmer" ? confirmerAlerte(jeton) : annulerAlerte(jeton)), null as EtatAlerte);
  if (etat?.ok) return <p className="badge badge-ok" role="status" style={{ whiteSpace: "normal" }}>{etat.ok}</p>;
  return (
    <form action={executer}>
      {etat?.erreur && <p className="badge badge-alerte" role="alert">{etat.erreur}</p>}
      <button type="submit" className="bouton bouton-principal" disabled={enCours}>
        {enCours ? "Un instant…" : libelle}
      </button>
    </form>
  );
}
