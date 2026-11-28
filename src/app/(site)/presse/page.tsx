import type { Metadata } from "next";
import Link from "next/link";
import { EnTetePage } from "@/components/EnTetePage";
import { site } from "@/lib/config";
import { db } from "@/lib/db";
import { formatEntier } from "@/lib/format";
import { metadonnees } from "@/lib/seo";

export const metadata: Metadata = metadonnees({
  titre: "Espace presse",
  description: `${site.nom} en bref pour les journalistes : chiffres à jour, présentation du projet, visuels à télécharger et contact presse.`,
  chemin: "/presse",
});

/** Visuels libres de droits pour la presse (dossier public/presse). */
const VISUELS = [
  { fichier: "/presse/fiche-commune.png", titre: "Fiche d'une commune : identité, situation, mairie", format: "PNG, 1920 × 1080" },
  { fichier: "/presse/fiche-essentiel.png", titre: "« L'essentiel » : le budget résumé et comparé", format: "PNG, 1920 × 1080" },
  { fichier: "/presse/logo-le-petit-grand-livre.png", titre: `Logo ${site.nom}`, format: "PNG, 1024 × 1024" },
];

export default async function Presse() {
  const [communes, nbDocuments, nbDemandes, nbChantiers, exercices] = await Promise.all([
    db.commune.aggregate({ where: { departement: { actif: true } }, _count: true, _sum: { population: true } }),
    db.document.count({ where: { statut: "PUBLIE" } }),
    db.demande.count({ where: { statut: { not: "BROUILLON" } } }),
    db.operation.count(),
    db.agregatFinancier.aggregate({ _min: { exercice: true }, _max: { exercice: true } }),
  ]);
  const contact = site.asso.emailPresse || site.asso.email;
  const chiffres = [
    { valeur: formatEntier(communes._count), libelle: "communes couvertes" },
    { valeur: formatEntier(communes._sum.population ?? 0), libelle: "habitants" },
    { valeur: formatEntier(nbDocuments), libelle: "documents de mairies publiés" },
    { valeur: formatEntier(nbDemandes), libelle: "demandes adressées aux mairies" },
    { valeur: formatEntier(nbChantiers), libelle: "chantiers de travaux reconstitués" },
    ...(exercices._min.exercice ? [{ valeur: `${exercices._min.exercice}-${exercices._max.exercice}`, libelle: "comptes publiés (OFGL)" }] : []),
  ];

  return (
    <>
      <EnTetePage
        ariane={[{ libelle: "Presse" }]}
        surtitre="Presse"
        titre={<>Espace presse</>}
        chapo={<>Le projet en bref, des chiffres à jour, des visuels à télécharger et un contact pour les journalistes.</>}
      />
      <section className="section">
        <div className="conteneur page-avec-sommaire">
          <nav className="sommaire" aria-labelledby="titre-sommaire">
            <h2 id="titre-sommaire">Sommaire</h2>
            <ol>
              <li>
                <a href="#en-bref">En bref</a>
              </li>
              <li>
                <a href="#chiffres">Chiffres</a>
              </li>
              <li>
                <a href="#visuels">Visuels</a>
              </li>
              <li>
                <a href="#contact-presse">Contact presse</a>
              </li>
            </ol>
          </nav>
          <div className="prose">
            <h2 id="en-bref">En bref</h2>
            <p>
              {site.nom} présente, commune par commune, le budget, la dette et les travaux des communes, et publie les documents obtenus
              auprès des mairies au titre du droit d&apos;accès aux documents administratifs (budgets, délibérations, factures). Les
              données personnelles y sont masquées avant publication, et les indemnités des élus sont présentées par fonction.
            </p>
            <p>
              La plateforme est gratuite et indépendante. Elle est éditée par l&apos;association{" "}
              {site.asso.site ? <a href={site.asso.site}>{site.asso.nom}</a> : site.asso.nom}, basée à Lavalette (Aude), et développée
              par {site.directeurPublication ? site.directeurPublication.split(",")[0] : "son président"}, lycéen et président de
              l&apos;association. Elle ne porte aucun jugement sur la gestion des communes&nbsp;: des chiffres, des sources et les
              documents.
            </p>
            <p>
              Comment sont produits les chiffres et traités les documents&nbsp;: <Link prefetch={false} href="/methodologie">méthodologie</Link>.
              Le code est publié sous licence AGPL-3.0, les données sous Licence Ouverte 2.0.
            </p>

            <h2 id="chiffres">Chiffres</h2>
            <dl className="chiffres-presse">
              {chiffres.map((c) => (
                <div key={c.libelle}>
                  <dt>{c.libelle}</dt>
                  <dd className="chiffres">{c.valeur}</dd>
                </div>
              ))}
            </dl>
            <p className="petit discret">Chiffres lus en base à l&apos;affichage de cette page.</p>

            <h2 id="visuels">Visuels</h2>
            <p>
              Libres de reproduction pour illustrer un article sur {site.nom}, avec la mention «&nbsp;{site.nom}&nbsp;». Pas de photo du
              fondateur.
            </p>
            <ul className="visuels-presse">
              {VISUELS.map((v) => (
                <li key={v.fichier}>
                  <a href={v.fichier} download>
                    {/* eslint-disable-next-line @next/next/no-img-element -- aperçu d'un fichier à télécharger tel quel */}
                    <img src={v.fichier} alt="" loading="lazy" width={480} height={v.fichier.includes("logo") ? 480 : 270} />
                    <span>{v.titre}</span>
                    <span className="petit discret">{v.format}</span>
                  </a>
                </li>
              ))}
            </ul>

            <h2 id="contact-presse">Contact presse</h2>
            <p>
              {contact ? <a href={`mailto:${contact}`}>{contact}</a> : "Adresse à venir"}. Interviews par téléphone ou en audio.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
