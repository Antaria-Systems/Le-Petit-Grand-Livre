import { stat } from "node:fs/promises";
import { Ico } from "@/components/Icones";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { EnTetePage } from "@/components/EnTetePage";
import { BoutonCopier } from "@/components/presse/BoutonCopier";
import { dateDocument } from "@/components/presse/EnteteDocument";
import { site } from "@/lib/config";
import { formatEntier } from "@/lib/format";
import { chiffresPresse, contactPresse, CREDIT, DATES_CLES, exemplesFiches, listeChiffres, presentations, QUESTIONS } from "@/lib/presse";
import { metadonnees } from "@/lib/seo";

export const metadata: Metadata = metadonnees({
  titre: "Espace presse",
  description: `Communiqué et dossier de presse, chiffres à jour, visuels libres de droits, données des communes et contact presse de ${site.nom}.`,
  chemin: "/presse",
});

/** Fichiers générés par scripts/presse/generer-pdf.mjs, dans public/presse. */
const FICHIERS = {
  communique: "/presse/communique-de-presse-le-petit-grand-livre.pdf",
  dossier: "/presse/dossier-de-presse-le-petit-grand-livre.pdf",
  kit: "/presse/kit-visuels-le-petit-grand-livre.zip",
};

const VISUELS = [
  { fichier: "/presse/fiche-commune.png", titre: "Fiche d'une commune", detail: "Identité, situation, contact de la mairie", format: "PNG · 2560 × 1440" },
  { fichier: "/presse/fiche-essentiel.png", titre: "« L'essentiel »", detail: "Le budget résumé et comparé", format: "PNG · 2560 × 1440" },
  { fichier: "/presse/departement.png", titre: "Un département", detail: "La carte et la liste des communes", format: "PNG · 2560 × 1440" },
  { fichier: "/presse/mobile.png", titre: "Sur téléphone", detail: "Une fiche sur mobile", format: "PNG · 1170 × 2532" },
  { fichier: "/presse/logo-horizontal.png", titre: "Logo horizontal", detail: "Sur fond clair", format: "PNG · fond transparent" },
  { fichier: "/presse/logo-carre.png", titre: "Logo carré", detail: "Icône seule, aussi en SVG dans le kit", format: "PNG · 1024 × 1024" },
];

/** Taille d'un fichier de public/, « 245 Ko » ; null s'il n'a pas encore été généré. */
async function taille(fichier: string): Promise<string | null> {
  try {
    const { size } = await stat(path.join(process.cwd(), "public", fichier));
    return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(size / 1024))} Ko`;
  } catch {
    return null;
  }
}

export default async function Presse() {
  const [c, exemples, tailles] = await Promise.all([
    chiffresPresse(),
    exemplesFiches(),
    Promise.all([taille(FICHIERS.communique), taille(FICHIERS.dossier), taille(FICHIERS.kit)]),
  ]);
  const [tailleCommunique, tailleDossier, tailleKit] = tailles;
  const contact = contactPresse();
  const textes = presentations(c);
  const departement = c.departements[0];

  const telechargements = [
    tailleCommunique && {
      href: FICHIERS.communique,
      titre: "Communiqué de presse",
      detail: "Une page : le projet, les chiffres, le contact.",
      meta: `PDF · ${tailleCommunique}`,
      web: "/presse/communique",
    },
    tailleDossier && {
      href: FICHIERS.dossier,
      titre: "Dossier de presse",
      detail: "Le projet, une fiche en images, la méthode, le cadre légal, l'équipe, les questions fréquentes.",
      meta: `PDF · ${tailleDossier}`,
      web: "/presse/dossier",
    },
    tailleKit && {
      href: FICHIERS.kit,
      titre: "Kit visuels",
      detail: "Logos (PNG, SVG) et captures d'écran en haute définition.",
      meta: `ZIP · ${tailleKit}`,
    },
    departement && {
      href: `/departements/${departement.code}/donnees.csv`,
      titre: `Données des communes (${departement.nom})`,
      detail: `Une ligne par commune : budget, dette, impôts locaux, documents publiés. Pour vos classements et cartes.`,
      meta: `CSV · ${formatEntier(c.communes)} communes`,
    },
  ].filter((t): t is { href: string; titre: string; detail: string; meta: string; web?: string } => Boolean(t));

  return (
    <>
      <EnTetePage
        ariane={[{ libelle: "Presse" }]}
        surtitre="Espace presse"
        titre={<>Écrire sur {site.nom}</>}
        chapo={
          <>
            Communiqué et dossier de presse, chiffres à jour, visuels libres de droits et données des communes&nbsp;: tout ce qu&apos;il
            faut pour un article, et un contact direct.
          </>
        }
        cote={
          <div className="contact-presse">
            <p className="surtitre">Contact presse</p>
            <p className="contact-presse-nom">
              {contact.nom}
              {contact.fonction && <span>{contact.fonction}</span>}
            </p>
            <p className="contact-presse-liens">
              {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
              {contact.telephone && <a href={`tel:${contact.telephone.replace(/\s/g, "")}`}>{contact.telephone}</a>}
            </p>
            <p className="petit">
              <strong>{contact.delai}.</strong> Interviews par téléphone ou en audio.
            </p>
          </div>
        }
      />

      <section className="section">
        <div className="conteneur page-avec-sommaire">
          <nav className="sommaire" aria-labelledby="titre-sommaire">
            <h2 id="titre-sommaire"><Ico nom="liste" />Sommaire</h2>
            <ol>
              <li><a href="#telechargements">À télécharger</a></li>
              <li><a href="#en-bref">Le projet en bref</a></li>
              <li><a href="#chiffres">Chiffres clés</a></li>
              <li><a href="#dates">Dates clés</a></li>
              <li><a href="#exemples">Fiches à consulter</a></li>
              <li><a href="#garanties">Méthode et garanties</a></li>
              <li><a href="#questions">Questions fréquentes</a></li>
              <li><a href="#visuels">Visuels</a></li>
              <li><a href="#citer">Citer la plateforme</a></li>
              <li><a href="#contact-presse">Contact presse</a></li>
            </ol>
          </nav>

          <div className="prose">
            <h2 id="telechargements"><Ico nom="telecharger" />À télécharger</h2>
            <ul className="telechargements">
              {telechargements.map((t) => (
                <li key={t.href}>
                  <a href={t.href} download className="telechargement">
                    <span className="telechargement-titre">{t.titre}</span>
                    <span className="telechargement-detail">{t.detail}</span>
                    <span className="telechargement-meta">{t.meta}</span>
                  </a>
                  {t.web && (
                    <Link prefetch={false} href={t.web} className="petit telechargement-web">
                      Version web
                    </Link>
                  )}
                </li>
              ))}
            </ul>

            <h2 id="en-bref"><Ico nom="etoile" />Le projet en bref</h2>
            <p>Trois présentations prêtes à reprendre, de la plus courte à la plus complète.</p>
            {[
              ["En une phrase", textes.phrase],
              ["En quelques lignes", textes.court],
              ["En un paragraphe", textes.long],
            ].map(([titre, texte]) => (
              <div key={titre} className="texte-repris">
                <div className="texte-repris-tete">
                  <h3>{titre}</h3>
                  <BoutonCopier texte={texte} />
                </div>
                <p>{texte}</p>
              </div>
            ))}

            <h2 id="chiffres"><Ico nom="graphique" />Chiffres clés</h2>
            <dl className="chiffres-presse">
              {listeChiffres(c).map((x) => (
                <div key={x.libelle}>
                  <dt>{x.libelle}</dt>
                  <dd className="chiffres">{x.valeur}</dd>
                </div>
              ))}
            </dl>
            <p className="petit discret">
              Au {dateDocument(c.le)}, lus en base à l&apos;affichage de cette page.
              {c.communesAvecDocuments > 0 &&
                ` Documents publiés pour ${formatEntier(c.communesAvecDocuments)} commune${c.communesAvecDocuments > 1 ? "s" : ""} ; les autres demandes sont en cours.`}
            </p>

            <h2 id="dates"><Ico nom="calendrier" />Dates clés</h2>
            <ol className="dates-cles">
              {DATES_CLES.map((d) => (
                <li key={d.date + d.fait}>
                  <strong>{d.date}</strong>
                  <span>{d.fait}</span>
                </li>
              ))}
            </ol>

            <h2 id="exemples"><Ico nom="recherche" />Fiches à consulter</h2>
            <p>Des exemples pour se faire une idée, ou pour illustrer un article.</p>
            <ul className="liste-communes exemples-presse">
              {exemples.map((e) => (
                <li key={e.slug}>
                  <Link prefetch={false} href={`/communes/${e.slug}`}>
                    <span>{e.nom}</span>
                    <span className="discret">{e.precision}</span>
                  </Link>
                </li>
              ))}
            </ul>

            <h2 id="garanties"><Ico nom="bouclier" />Méthode et garanties</h2>
            <ul>
              <li>
                <strong>Sources publiques</strong>&nbsp;: comptes des communes publiés par l&apos;OFGL d&apos;après les comptes de la DGFiP, et
                documents obtenus auprès des mairies au titre de l&apos;article L.311-1 du CRPA.
              </li>
              <li>
                <strong>Données personnelles</strong>&nbsp;: coordonnées, données bancaires et signatures masquées, chaque document vérifié à
                la main&nbsp;; indemnités et frais des élus présentés par fonction.
              </li>
              <li>
                <strong>Neutralité</strong>&nbsp;: des faits chiffrés et leurs sources, comparés à la médiane des communes de même taille,
                sans commentaire sur les choix des élus.
              </li>
              <li>
                <strong>Mesure</strong>&nbsp;: une demande groupée par commune et par an.
              </li>
              <li>
                <strong>Correction</strong>&nbsp;: une erreur signalée est corrigée, ou le document retiré, au plus vite.
              </li>
            </ul>
            <p>
              Le détail&nbsp;: <Link prefetch={false} href="/methodologie">méthodologie et sources</Link>.
            </p>

            <h2 id="questions"><Ico nom="question" />Questions fréquentes</h2>
            <div className="questions-presse">
              {QUESTIONS.map((q) => (
                <details key={q.question}>
                  <summary>{q.question}</summary>
                  <p>{q.reponse}</p>
                </details>
              ))}
            </div>

            <h2 id="visuels"><Ico nom="camera" />Visuels</h2>
            <p>
              Libres de reproduction pour illustrer un article sur {site.nom}, avec la mention «&nbsp;{site.nom}&nbsp;». Pas de photo du
              fondateur.{tailleKit && <> Tous les visuels en une fois&nbsp;: <a href={FICHIERS.kit} download>kit visuels (ZIP, {tailleKit})</a>.</>}
            </p>
            <ul className="visuels-presse">
              {VISUELS.map((v) => (
                <li key={v.fichier}>
                  <a href={v.fichier} download>
                    {/* eslint-disable-next-line @next/next/no-img-element -- aperçu d'un fichier à télécharger tel quel */}
                    <img src={v.fichier} alt="" loading="lazy" width={480} height={270} />
                    <span>{v.titre}</span>
                    <span className="petit discret">
                      {v.detail} · {v.format}
                    </span>
                  </a>
                </li>
              ))}
            </ul>

            <h2 id="citer"><Ico nom="citation" />Citer la plateforme</h2>
            <div className="texte-repris">
              <div className="texte-repris-tete">
                <h3>Mention de source</h3>
                <BoutonCopier texte={CREDIT} />
              </div>
              <p>{CREDIT}</p>
            </div>
            <p>
              Les données de la plateforme sont publiées sous{" "}
              <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/">Licence Ouverte 2.0</a>&nbsp;: libres de réutilisation, en
              mentionnant la source. Chaque fiche propose aussi ses données en CSV.
            </p>

            <h2 id="contact-presse"><Ico nom="megaphone" />Contact presse</h2>
            <p>
              <strong>{contact.nom}</strong>
              {contact.fonction ? `, ${contact.fonction}` : ""}
              <br />
              {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
              {contact.telephone && (
                <>
                  {" · "}
                  <a href={`tel:${contact.telephone.replace(/\s/g, "")}`}>{contact.telephone}</a>
                </>
              )}
            </p>
            <p>
              {contact.delai}. {contact.modalites}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
