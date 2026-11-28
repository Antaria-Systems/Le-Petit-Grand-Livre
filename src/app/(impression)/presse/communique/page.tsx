import type { Metadata } from "next";
import { dateDocument, MarqueDocument } from "@/components/presse/EnteteDocument";
import { site } from "@/lib/config";
import { formatEntier } from "@/lib/format";
import { chiffresPresse, contactPresse, listeChiffres, territoire } from "@/lib/presse";

export const metadata: Metadata = { title: "Communiqué de presse" };

/** Communiqué de presse d'une page A4 (imprimé en PDF pour la page Presse). */
export default async function Communique() {
  const [c, contact] = [await chiffresPresse(), contactPresse()];
  const lieu = territoire(c);
  const domaine = site.url.replace(/^https?:\/\//, "");
  return (
    <article className="pr-presse">
      <header className="pr-entete">
        <MarqueDocument />
        <p className="pr-type">
          <strong>Communiqué de presse</strong>
          Lavalette (Aude), le {dateDocument(c.le)}
        </p>
      </header>

      <h1 className="pr-titre">Un lycéen de l&apos;Aude ouvre les comptes des {formatEntier(c.communes)} communes du département</h1>
      <p className="pr-chapo">
        Gratuite et indépendante, la plateforme {site.nom} présente le budget, la dette et les travaux de chaque commune de {lieu}, et
        publie les documents obtenus auprès des mairies. Elle est développée par {contact.nom}, lycéen et président de l&apos;association{" "}
        {site.asso.nom}, basée à Lavalette.
      </p>

      <p>
        Combien ma commune dépense-t-elle&nbsp;? Est-elle endettée&nbsp;? Que coûtent ses travaux&nbsp;? Ces informations sont publiques,
        mais dispersées et difficiles à lire. {site.nom} les rassemble sur une fiche par commune, en langage courant, avec ses sources.
        Pour chaque commune, on y trouve&nbsp;:
      </p>
      <ul>
        <li>
          les comptes de {c.premierExercice} à {c.dernierExercice} publiés par l&apos;Observatoire des finances et de la gestion publique
          locales (OFGL)&nbsp;: dépenses, recettes, épargne, dette, impôts locaux, dotations&nbsp;;
        </li>
        <li>une comparaison avec la médiane des communes de même taille, et un résumé en quelques phrases&nbsp;;</li>
        <li>les indemnités des élus, présentées par fonction (maire, adjoints), jamais nominativement&nbsp;;</li>
        <li>
          les documents obtenus auprès de la mairie au titre du droit d&apos;accès aux documents administratifs&nbsp;: budgets,
          délibérations, factures, publiés après masquage des données personnelles.
        </li>
      </ul>

      <dl className="pr-chiffres">
        {listeChiffres(c).map((x) => (
          <div key={x.libelle}>
            <dt>{x.libelle}</dt>
            <dd>{x.valeur}</dd>
          </div>
        ))}
      </dl>

      <blockquote className="pr-citation">
        «&nbsp;Les finances de nos communes sont publiques, mais peu de gens savent où les trouver ni comment les lire. Je voulais
        qu&apos;un habitant comprenne en deux minutes où va l&apos;argent de sa commune&nbsp;: des chiffres, des sources et les documents,
        sans jugement.&nbsp;»
        <footer>
          {contact.nom}, président d&apos;{site.asso.nom}
        </footer>
      </blockquote>

      <p>
        La plateforme ne porte aucune appréciation sur la gestion des communes. Une mairie ou un habitant peut signaler une erreur,
        corrigée ou retirée au plus vite. Le code est libre (AGPL-3.0), les données sont publiées sous Licence Ouverte 2.0, et le projet
        est référencé sur data.gouv.fr. Après {lieu}, la plateforme s&apos;étendra département par département.
      </p>

      <div className="pr-pied">
        <section className="pr-encadre">
          <h2>À propos d&apos;{site.asso.nom}</h2>
          <p>
            Association loi 1901 déclarée en septembre 2026 à Lavalette (Aude). Elle crée et entretient les sites et outils numériques des
            indépendants, des associations et des petites entreprises, et développe des projets citoyens ouverts.
          </p>
        </section>
        <section className="pr-encadre pr-contact">
          <h2>Contact presse</h2>
          <p>
            <strong>{contact.nom}</strong>
            <br />
            {contact.email}
            {contact.telephone && (
              <>
                <br />
                {contact.telephone}
              </>
            )}
            <br />
            {contact.delai} · interviews par téléphone ou en audio
            <br />
            Dossier et visuels&nbsp;: <span style={{ whiteSpace: "nowrap" }}>{domaine}/presse</span>
          </p>
        </section>
      </div>
    </article>
  );
}
