import type { Metadata } from "next";
import { EnTetePage } from "@/components/EnTetePage";
import { infosJeton } from "@/lib/prevenez-moi";
import { BoutonAlerte } from "../BoutonAlerte";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirmer mon alerte", robots: { index: false, follow: false, nocache: true } };

// Le lien du courriel n'agit pas à l'ouverture (les antivirus et aperçus l'ouvrent) : il faut cliquer sur le bouton.
export default async function Confirmer({ searchParams }: { searchParams: Promise<{ jeton?: string }> }) {
  const jeton = String((await searchParams).jeton ?? "");
  const info = jeton ? await infosJeton(jeton) : null;
  return (
    <>
      <EnTetePage ariane={[{ libelle: "Confirmer mon alerte" }]} titre="Confirmer mon alerte" />
      <section className="section">
        <div className="conteneur page-centree">
          <div className="carte carte-connexion">
            {!info ? (
              <p>Ce lien n&apos;est plus valable. Vous pouvez refaire la demande depuis la page d&apos;accueil.</p>
            ) : info.confirmeLe ? (
              <p>C&apos;est déjà confirmé : nous vous écrirons une fois, quand le département {info.departement.nom} sera couvert.</p>
            ) : (
              <>
                <p>
                  Voulez-vous être prévenu(e) <strong>une seule fois</strong>, quand le département {info.departement.nom} sera couvert&nbsp;?
                </p>
                <BoutonAlerte jeton={jeton} action="confirmer" libelle="Oui, me prévenir" />
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
