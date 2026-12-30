import type { Metadata } from "next";
import { EnTetePage } from "@/components/EnTetePage";
import { infosJeton } from "@/lib/prevenez-moi";
import { BoutonAlerte } from "../BoutonAlerte";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Annuler mon alerte", robots: { index: false, follow: false, nocache: true } };

export default async function Desinscription({ searchParams }: { searchParams: Promise<{ jeton?: string }> }) {
  const jeton = String((await searchParams).jeton ?? "");
  const info = jeton ? await infosJeton(jeton) : null;
  return (
    <>
      <EnTetePage ariane={[{ libelle: "Annuler mon alerte" }]} titre="Annuler mon alerte" />
      <section className="section">
        <div className="conteneur page-centree">
          <div className="carte carte-connexion">
            {!info ? (
              <p>Ce lien n&apos;est plus valable : votre adresse a déjà été supprimée, ou l&apos;alerte a été envoyée.</p>
            ) : (
              <>
                <p>Supprimer votre adresse de l&apos;alerte pour le département {info.departement.nom}&nbsp;?</p>
                <BoutonAlerte jeton={jeton} action="annuler" libelle="Oui, supprimer mon adresse" />
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
