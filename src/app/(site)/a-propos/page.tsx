import type { Metadata } from "next";
import { Ico } from "@/components/Icones";
import { EnTetePage } from "@/components/EnTetePage";
import { ACompleter } from "@/components/ACompleter";
import { site } from "@/lib/config";
import { metadonnees } from "@/lib/seo";

export const metadata: Metadata = metadonnees({
  titre: "À propos",
  description: `${site.nom} : une plateforme associative et indépendante pour rendre lisibles les finances des communes.`,
  chemin: "/a-propos",
});

export default function APropos() {
  return (
    <>
      <EnTetePage
        ariane={[{ libelle: "À propos" }]}
        surtitre="À propos"
        titre={<>Rendre lisibles les finances locales</>}
        chapo={
          <>
            Les comptes des communes sont publics, mais dispersés dans des fichiers de plusieurs centaines de milliers de
          lignes. Les documents les plus parlants (indemnités, frais, factures de travaux) ne sont souvent publiés nulle
          part.
          </>
        }
      />
      <section className="section">
        <div className="conteneur page-avec-sommaire">
          <nav className="sommaire" aria-labelledby="titre-sommaire">
            <h2 id="titre-sommaire"><Ico nom="liste" />Sommaire</h2>
            <ol>
              <li>
                <a href="#pourquoi-ce-nom">Pourquoi ce nom</a>
              </li>
              <li>
                <a href="#qui-sommes-nous">Qui sommes-nous</a>
              </li>
              <li>
                <a href="#notre-ligne">Notre ligne</a>
              </li>
              <li>
                <a href="#contact">Contact</a>
              </li>
            </ol>
          </nav>
          <div className="prose">
            <p>
              {site.nom} est né d&apos;une demande de documents adressée à la mairie d&apos;un village de l&apos;Aude. Le
              principe est simple&nbsp;: demander ces documents à toutes les mairies, dans le respect du droit d&apos;accès
              prévu par le CRPA, puis les publier sous une forme que chacun peut comprendre.
            </p>

            <h2 id="pourquoi-ce-nom"><Ico nom="livreOuvert" />Pourquoi ce nom</h2>
            <p>
              En comptabilité, le <em>grand livre</em> est le registre où sont inscrites toutes les opérations
              d&apos;une organisation. Celui des communes existe, mais il est réservé aux spécialistes. {site.nom} en est la
              version lisible par tout le monde.
            </p>

            <h2 id="qui-sommes-nous"><Ico nom="personnes" />Qui sommes-nous</h2>
            <p>
              La plateforme est éditée par l&apos;association <ACompleter valeur={site.asso.nom} libelle="nom de l'association" />.
              Elle est indépendante&nbsp;: elle n&apos;est rattachée ni à l&apos;État, ni à une collectivité, ni à un parti politique.
            </p>

            <h2 id="notre-ligne"><Ico nom="boussole" />Notre ligne</h2>
            <ul>
              <li>Des faits et des sources, pas de commentaire sur les choix des élus.</li>
              <li>Une demande par an et par commune, pour ne pas surcharger les secrétariats de mairie.</li>
              <li>Des données personnelles protégées&nbsp;: occultation systématique, indemnités et frais présentés par fonction.</li>
              <li>Tout est ouvert&nbsp;: code sous licence AGPL-3.0, données sous Licence Ouverte 2.0.</li>
            </ul>

            <h2 id="contact"><Ico nom="courrier" />Contact</h2>
            <p>
              <ACompleter valeur={site.asso.email} libelle="adresse de contact" />
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
