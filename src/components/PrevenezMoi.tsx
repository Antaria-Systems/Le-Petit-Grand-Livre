"use client";

import Link from "next/link";
import { useActionState } from "react";
import { sInscrire } from "@/app/(site)/prevenez-moi/actions";
import { Ico } from "./Icones";

/** « Prévenez-moi quand mon département sera couvert » : un seul courriel, après double confirmation. */
export function PrevenezMoi({ departements, defaut, titre = true }: { departements: { code: string; nom: string }[]; defaut?: string; titre?: boolean }) {
  const [etat, executer, enCours] = useActionState(sInscrire, null);
  return (
    <div className="prevenez-moi">
      {titre && (
        <h2>
          <Ico nom="courrier" />
          Votre département n&apos;est pas encore couvert&nbsp;?
        </h2>
      )}
      <p>
        Laissez votre adresse&nbsp;: nous vous écrirons <strong>une seule fois</strong>, quand ses communes seront disponibles. Pas de lettre d&apos;information, pas de publicité,
        et votre adresse est supprimée dès ce message.
      </p>
      {etat?.ok ? (
        <p className="badge badge-ok" role="status" style={{ whiteSpace: "normal" }}>
          {etat.ok}
        </p>
      ) : (
        <form action={executer} className="prevenez-moi-formulaire">
          <label className="champ">
            <span>Département</span>
            <select name="departement" defaultValue={defaut ?? ""} required>
              <option value="" disabled>
                Choisir…
              </option>
              {departements.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.nom} ({d.code})
                </option>
              ))}
            </select>
          </label>
          <label className="champ">
            <span>Adresse électronique</span>
            <input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="vous@exemple.fr" />
          </label>
          {/* Champ piège pour les robots */}
          <div aria-hidden="true" className="champ-piege">
            <label>
              Ne pas remplir <input name="site" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          {etat?.erreur && (
            <p className="badge badge-alerte" role="alert" style={{ whiteSpace: "normal" }}>
              {etat.erreur}
            </p>
          )}
          <button type="submit" className="bouton bouton-principal" disabled={enCours}>
            {enCours ? "Envoi…" : "Me prévenir"}
          </button>
          <p className="petit discret">
            Un courriel de confirmation vous sera envoyé. Responsable&nbsp;: l&apos;association Antaria Systems. Détails et droits dans les{" "}
            <Link prefetch={false} href="/mentions-legales#alerte-departement">
              mentions légales
            </Link>
            .
          </p>
        </form>
      )}
    </div>
  );
}
