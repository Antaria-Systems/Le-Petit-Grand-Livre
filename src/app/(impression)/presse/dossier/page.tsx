import type { Metadata } from "next";
import { dateDocument, MarqueDocument } from "@/components/presse/EnteteDocument";
import { site } from "@/lib/config";
import { formatEntier } from "@/lib/format";
import { chiffresPresse, contactPresse, CREDIT, DATES_CLES, exemplesFiches, listeChiffres, presentations, QUESTIONS, territoire } from "@/lib/presse";

export const metadata: Metadata = { title: "Dossier de presse" };

/** Dossier de presse A4 (imprimé en PDF pour la page Presse). */
export default async function Dossier() {
  const [c, exemples] = await Promise.all([chiffresPresse(), exemplesFiches()]);
  const contact = contactPresse();
  const textes = presentations(c);
  const lieu = territoire(c);
  const domaine = site.url.replace(/^https?:\/\//, "");
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(c.le);
  const departement = c.departements[0];

  return (
    <article className="pr-presse">
      {/* Couverture */}
      <section className="pr-couverture">
        <MarqueDocument />
        <div>
          <p className="pr-couverture-type">Dossier de presse · {mois}</p>
          <h1>{site.nom}</h1>
          <p className="pr-couverture-accroche">
            Les finances des communes, en clair&nbsp;: budget, dette, travaux et documents des mairies, commune par commune.
          </p>
          <dl className="pr-chiffres">
            {listeChiffres(c)
              .slice(0, 3)
              .map((x) => (
                <div key={x.libelle}>
                  <dt>{x.libelle}</dt>
                  <dd>{x.valeur}</dd>
                </div>
              ))}
          </dl>
        </div>
        <div className="pr-couverture-pied">
          <p>
            <strong>Contact presse</strong>
            <br />
            {contact.nom}
            <br />
            {contact.email}
            {contact.telephone && (
              <>
                <br />
                {contact.telephone}
              </>
            )}
          </p>
          <p style={{ textAlign: "right" }}>
            {domaine}
            <br />
            Édité par l&apos;association {site.asso.nom}
          </p>
        </div>
      </section>

      {/* 1. En bref */}
      <section className="pr-section">
        <p className="pr-surtitre">En bref</p>
        <h2>Les finances de chaque commune, lisibles par tous</h2>
        <p className="pr-section-intro">{textes.phrase}</p>
        <p>{textes.long}</p>
        <dl className="pr-chiffres">
          {listeChiffres(c).map((x) => (
            <div key={x.libelle}>
              <dt>{x.libelle}</dt>
              <dd>{x.valeur}</dd>
            </div>
          ))}
        </dl>
        <p className="pr-chiffres-date">Chiffres au {dateDocument(c.le)}.</p>
        <h3>Pourquoi</h3>
        <p>
          Les comptes des communes sont publics, mais dispersés dans des fichiers de plusieurs centaines de milliers de lignes, et les
          documents les plus parlants (indemnités, frais, factures de travaux) ne sont souvent publiés nulle part. Un habitant qui veut
          savoir où va l&apos;argent de sa commune ne sait ni où chercher, ni comment lire ce qu&apos;il trouve.
        </p>
      </section>

      {/* 2. Une fiche */}
      <section className="pr-section">
        <p className="pr-surtitre">La plateforme</p>
        <h2>Ce que l&apos;on trouve sur une fiche</h2>
        <p className="pr-section-intro">
          Une fiche par commune&nbsp;: {formatEntier(c.communes)} dans {lieu}, accessibles par la carte, la liste du département ou la
          recherche.
        </p>
        <ul>
          <li>
            <strong>L&apos;essentiel</strong>&nbsp;: le budget résumé en quelques phrases, comparé à la médiane des communes de même taille.
          </li>
          <li>
            <strong>Budget</strong>&nbsp;: dépenses, recettes, épargne, dette, impôts locaux et dotations de {c.premierExercice} à{" "}
            {c.dernierExercice}, en euros et par habitant.
          </li>
          <li>
            <strong>Travaux et marchés</strong>&nbsp;: les chantiers reconstitués à partir des délibérations, devis et factures.
          </li>
          <li>
            <strong>Élus</strong>&nbsp;: indemnités et frais par fonction, avec le barème légal.
          </li>
          <li>
            <strong>Documents</strong>&nbsp;: les pièces obtenues auprès de la mairie, consultables et téléchargeables.
          </li>
        </ul>
        <figure className="pr-figure">
          {/* eslint-disable-next-line @next/next/no-img-element -- document imprimé */}
          <img src="/presse/fiche-commune.png" alt="En-tête de la fiche de la commune de Lavalette" />
          <figcaption>L&apos;en-tête d&apos;une fiche&nbsp;: identité de la commune, situation dans le département, contact de la mairie.</figcaption>
        </figure>
        <figure className="pr-figure">
          {/* eslint-disable-next-line @next/next/no-img-element -- document imprimé */}
          <img src="/presse/fiche-essentiel.png" alt="Section L'essentiel de la fiche de Lavalette" />
          <figcaption>«&nbsp;L&apos;essentiel&nbsp;»&nbsp;: le budget résumé et comparé aux communes de même taille.</figcaption>
        </figure>
      </section>

      {/* 3. Méthode */}
      <section className="pr-section">
        <p className="pr-surtitre">Méthode</p>
        <h2>De la donnée publique au document vérifié</h2>
        <ol className="pr-etapes">
          <li>
            <div>
              <h3>Rassembler l&apos;open data</h3>
              <p>
                Les comptes des communes publiés par l&apos;OFGL, d&apos;après les comptes de la DGFiP, et les référentiels officiels
                (Insee, Annuaire de l&apos;administration) sont mis en forme et comparés aux communes de même taille.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h3>Demander le reste aux mairies</h3>
              <p>
                Indemnités, frais, factures de travaux&nbsp;: une seule demande groupée par commune et par an, au titre du droit
                d&apos;accès aux documents administratifs (article L.311-1 du CRPA).
              </p>
            </div>
          </li>
          <li>
            <div>
              <h3>Occulter, vérifier, publier</h3>
              <p>
                Les documents sont analysés par reconnaissance de caractères, les données personnelles détectées puis masquées, et chaque
                page est vérifiée à la main avant publication.
              </p>
            </div>
          </li>
        </ol>
        <h3>Garanties</h3>
        <ul>
          <li>
            <strong>Données personnelles</strong>&nbsp;: coordonnées, données bancaires et signatures masquées&nbsp;; indemnités et frais des
            élus présentés par fonction.
          </li>
          <li>
            <strong>Neutralité</strong>&nbsp;: des faits chiffrés et leurs sources, aucun commentaire sur les choix des élus.
          </li>
          <li>
            <strong>Correction</strong>&nbsp;: une erreur signalée est corrigée, ou le document retiré, au plus vite.
          </li>
          <li>
            <strong>Mesure</strong>&nbsp;: une demande par commune et par an, pour ne pas surcharger les secrétariats de mairie.
          </li>
        </ul>
        <h3>Le cadre légal</h3>
        <p>
          Le code des relations entre le public et l&apos;administration (CRPA) donne à toute personne le droit d&apos;obtenir les
          documents administratifs (article L.311-1) et de les réutiliser librement. En cas de refus ou de silence, la Commission
          d&apos;accès aux documents administratifs (CADA) peut être saisie. Les comptes de l&apos;OFGL sont publiés sous Licence Ouverte
          2.0&nbsp;; les données de la plateforme le sont aussi, et son code est libre (AGPL-3.0).
        </p>
      </section>

      {/* 4. Qui */}
      <section className="pr-section">
        <p className="pr-surtitre">Qui sommes-nous</p>
        <h2>Une association, un lycéen, un projet ouvert</h2>
        <p className="pr-section-intro">
          {site.nom} est édité par {site.asso.nom}, une association loi 1901 basée à Lavalette (Aude), indépendante de l&apos;État, des
          collectivités et des partis.
        </p>
        <h3>L&apos;association</h3>
        <p>
          Déclarée en septembre 2026, {site.asso.nom} crée, héberge et entretient les sites et outils numériques des indépendants, des
          associations et des petites entreprises, et développe des projets citoyens ouverts. Ses bénéfices sont réinvestis dans ses
          projets&nbsp;; elle n&apos;a pas d&apos;actionnaires.
        </p>
        <h3>Le fondateur</h3>
        <p>
          {contact.nom}, lycéen, préside l&apos;association. Il a conçu et développé la plateforme de bout en bout&nbsp;: les données, les
          demandes aux mairies, l&apos;occultation des documents et l&apos;hébergement. Il est disponible pour des interviews par téléphone
          ou en audio.
        </p>
        <h3>Dates clés</h3>
        <ol className="pr-dates">
          {DATES_CLES.map((d) => (
            <li key={d.date + d.fait}>
              <strong>{d.date}</strong>
              {d.fait}
            </li>
          ))}
        </ol>
      </section>

      {/* 5. Questions */}
      <section className="pr-section">
        <p className="pr-surtitre">Questions fréquentes</p>
        <h2>Ce que l&apos;on nous demande</h2>
        <dl className="pr-questions">
          {QUESTIONS.map((q) => (
            <div key={q.question}>
              <dt>{q.question}</dt>
              <dd>{q.reponse}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 6. Ressources */}
      <section className="pr-section">
        <p className="pr-surtitre">Ressources</p>
        <h2>Pour écrire sur {site.nom}</h2>
        <h3>Textes à reprendre</h3>
        <div className="pr-texte-repris">
          <span>En une phrase</span>
          {textes.phrase}
        </div>
        <div className="pr-texte-repris">
          <span>En quelques lignes</span>
          {textes.court}
        </div>
        <h3>Fiches à consulter</h3>
        <ul className="pr-liens">
          {exemples.map((e) => (
            <li key={e.slug}>
              <a href={`${site.url}/communes/${e.slug}`}>
                {e.nom}
                {e.population ? ` (${formatEntier(e.population)} hab.)` : ""}
              </a>
              <span>{e.precision}</span>
            </li>
          ))}
        </ul>
        <h3>Liens utiles</h3>
        <ul className="pr-liens">
          <li>
            <a href={`${site.url}/presse`}>{domaine}/presse</a>
            <span>visuels, communiqué, chiffres à jour</span>
          </li>
          {departement && (
            <li>
              <a href={`${site.url}/departements/${departement.code}/donnees.csv`}>Données des communes ({departement.nom}, CSV)</a>
              <span>une ligne par commune, Licence Ouverte 2.0</span>
            </li>
          )}
          <li>
            <a href={`${site.url}/methodologie`}>{domaine}/methodologie</a>
            <span>sources, définitions, occultation</span>
          </li>
          {site.codeSource && (
            <li>
              <a href={site.codeSource}>Code source</a>
              <span>licence AGPL-3.0</span>
            </li>
          )}
        </ul>
        <h3>Citer la plateforme</h3>
        <p>
          «&nbsp;{CREDIT}&nbsp;». Les visuels de la page Presse sont libres de reproduction pour un article sur {site.nom}.
        </p>
        <div className="pr-encadre pr-contact" style={{ marginTop: "6mm" }}>
          <h3>Contact presse</h3>
          <p>
            <strong>{contact.nom}</strong>
            {contact.fonction ? `, ${contact.fonction}` : ""}
            <br />
            {contact.email}
            {contact.telephone ? ` · ${contact.telephone}` : ""}
            <br />
            {contact.delai}. {contact.modalites}
          </p>
        </div>
      </section>
    </article>
  );
}
