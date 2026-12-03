import Link from "next/link";
import { activerDepartement } from "@/app/admin/actions";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { SectionBudget } from "@/components/fiche/SectionBudget";
import { SectionEssentiel } from "@/components/fiche/SectionEssentiel";
import { verifierAdminPage } from "@/lib/admin";
import { apercuCommune, type ApercuCommune } from "@/lib/apercu";
import { db } from "@/lib/db";
import { referencesStrate } from "@/lib/finances";
import { formatEntier } from "@/lib/format";
import { formatDateHeureCourte } from "@/lib/heure";
import { libelleStrate } from "@/lib/strates";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ annee?: string; relire?: string }> };

const SANS_TRAVAUX = { facture: 0, nbChantiers: 0, nbChantiersFactures: 0, anneeMinFactures: null, anneeMaxFactures: null };

/**
 * Aperçu d'une commune lu en direct sur les API publiques : la fiche telle qu'elle serait avec les
 * seules données ouvertes. Rien n'est écrit en base.
 */
export default async function ApercuCommunePage({ params, searchParams }: Props) {
  await verifierAdminPage(); // défense en profondeur (en plus du proxy et du layout)
  const code = (await params).code.toUpperCase().slice(0, 10);
  const sp = await searchParams;

  let apercu: ApercuCommune | null;
  try {
    apercu = await apercuCommune(code, { rafraichir: sp.relire === "1" });
  } catch {
    return (
      <section className="section">
        <div className="conteneur">
          <p className="petit">
            <Link href="/admin/explorer">Explorer</Link> › {code}
          </p>
          <h1>Aperçu indisponible</h1>
          <p className="alerte alerte-attention" role="alert">
            Une des sources (geo.api.gouv.fr ou data.ofgl.fr) n&apos;a pas répondu à temps. Rien n&apos;a été enregistré.
          </p>
          <p>
            <Link href={`/admin/explorer/${code}?relire=1`} className="bouton">
              Réessayer
            </Link>
          </p>
        </div>
      </section>
    );
  }
  if (!apercu) {
    // Pas de notFound() : la page est déjà en cours d'envoi (loading.tsx), un message suffit.
    return (
      <section className="section">
        <div className="conteneur">
          <p className="petit">
            <Link href="/admin/explorer">Explorer</Link> › {code}
          </p>
          <h1>Commune introuvable</h1>
          <p>Aucune commune ne porte le code Insee « {code} » dans geo.api.gouv.fr.</p>
          <p>
            <Link href="/admin/explorer" className="bouton">
              Nouvelle recherche
            </Link>
          </p>
        </div>
      </section>
    );
  }

  const c = apercu;
  const [refs, tache] = await Promise.all([
    referencesStrate(c.strate),
    c.departement
      ? db.tache.findFirst({ where: { type: "IMPORTER_DEPARTEMENT", parametre: c.departement.code, statut: { in: ["EN_ATTENTE", "EN_COURS"] } }, select: { id: true } })
      : null,
  ]);
  const anneeDemandee = Number(sp.annee);
  const annee = c.finances.exercices.includes(anneeDemandee) ? anneeDemandee : c.finances.exercices[c.finances.exercices.length - 1];
  const siteMairie = c.mairie?.site?.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <>
      <div className="fiche-bandeau">
        <div className="conteneur fiche-bandeau-grille">
          <div className="fiche-identite">
            <p className="petit">
              <Link href="/admin/explorer">Explorer</Link> › {c.nom}
            </p>
            <p className="alerte alerte-info">
              Aperçu en direct, lu le {formatDateHeureCourte(c.lueLe)} sur geo.api.gouv.fr, data.ofgl.fr et l&apos;Annuaire de l&apos;administration.
              Rien n&apos;est enregistré ni publié. <Link href={`/admin/explorer/${c.code}?relire=1`}>Relire les sources</Link>
            </p>
            <p className="surtitre">
              Commune{c.departement ? ` · ${c.departement.nom} (${c.departement.code})` : ""}
              {c.region ? ` · ${c.region.nom}` : ""}
            </p>
            <h1>{c.nom}</h1>
            <dl className="faits">
              {c.population !== null && (
                <div>
                  <dt>Population</dt>
                  <dd className="chiffres">{formatEntier(c.population)} hab.</dd>
                </div>
              )}
              <div>
                <dt>Taille</dt>
                <dd>{libelleStrate(c.strate)}</dd>
              </div>
              {c.epciNom && (
                <div>
                  <dt>Intercommunalité</dt>
                  <dd>{c.epciNom}</dd>
                </div>
              )}
              <div>
                <dt>Codes</dt>
                <dd className="chiffres">
                  INSEE {c.code}
                  {c.codesPostaux[0] ? ` · ${c.codesPostaux.join(", ")}` : ""}
                  {c.siren ? ` · SIREN ${c.siren}` : ""}
                </dd>
              </div>
            </dl>
            <p className="fiche-documents-compteur">
              {c.finances.exercices.length
                ? `Comptes OFGL ${c.finances.exercices[0]} à ${c.finances.exercices[c.finances.exercices.length - 1]}`
                : "Pas de comptes OFGL pour cette commune"}
              {c.communeNouvelle ? " · commune nouvelle : comptes des communes fusionnées cumulés, montants par habitant recalculés" : ""}
            </p>
          </div>

          <aside className="fiche-cote">
            <div className="carte-mairie">
              <p className="surtitre">Mairie</p>
              {c.mairie ? (
                <>
                  {c.mairie.adresse && <p>{c.mairie.adresse}</p>}
                  <p className="carte-mairie-liens">
                    {c.mairie.telephone && <a href={`tel:${c.mairie.telephone.replace(/\s/g, "")}`}>{c.mairie.telephone}</a>}
                    {c.mairie.email && <a href={`mailto:${c.mairie.email}`}>{c.mairie.email}</a>}
                    {c.mairie.site && (
                      <a href={c.mairie.site} target="_blank" rel="noopener noreferrer">
                        {siteMairie}
                        <span className="sr-only"> (site de la mairie, nouvel onglet)</span>
                      </a>
                    )}
                  </p>
                </>
              ) : (
                <p className="discret">Coordonnées non trouvées dans l&apos;Annuaire de l&apos;administration.</p>
              )}
            </div>
            <div className="carte-mairie">
              <p className="surtitre">Sur le site</p>
              {c.couverte ? (
                <p>
                  Fiche publiée · <Link href={`/admin/communes/${c.code}`}>administrer</Link> ·{" "}
                  <Link href={`/communes/${c.couverte.slug}`}>fiche publique</Link>
                </p>
              ) : tache ? (
                <p>
                  <span className="badge badge-attente">Import en cours</span> du département {c.departement?.nom}.
                </p>
              ) : c.departement ? (
                <>
                  <p className="petit">
                    Pas de fiche&nbsp;: {c.departement.nom} n&apos;est pas couvert. Pour publier la fiche ou adresser une demande à la mairie, il
                    faut couvrir tout le département.
                  </p>
                  <FormulaireAction
                    action={activerDepartement}
                    confirmation={`Couvrir ${c.departement.nom} ? Ses communes, ses comptes et les coordonnées des mairies seront importés et publiés sur le site.`}
                  >
                    <input type="hidden" name="code" value={c.departement.code} />
                    <button type="submit" className="bouton petit-bouton">
                      Couvrir {c.departement.nom}
                    </button>
                  </FormulaireAction>
                </>
              ) : (
                <p className="petit discret">Département inconnu.</p>
              )}
            </div>
          </aside>
        </div>
      </div>

      <div className="conteneur">
        {annee !== undefined ? (
          <>
            <SectionEssentiel nom={c.nom} strate={c.strate} annee={annee} finances={c.finances} refs={refs} travaux={SANS_TRAVAUX} />
            <SectionBudget
              slug={c.code}
              nom={c.nom}
              strate={c.strate}
              annee={annee}
              finances={c.finances}
              refs={refs}
              lienAnnee={(y) => `/admin/explorer/${c.code}?annee=${y}#budget`}
              lienCsv={null}
            />
          </>
        ) : (
          <section className="bloc">
            <div className="vide">
              <strong>L&apos;OFGL ne publie pas de comptes pour cette commune.</strong>
            </div>
          </section>
        )}
        <section className="bloc">
          <p className="petit discret">
            L&apos;aperçu ne contient que les données ouvertes&nbsp;: ni chantiers, ni documents, ni indemnités des élus (ils viennent des demandes
            adressées à la mairie).
            {c.nbAgregatsAnnexes > 0 ? " La commune a aussi des budgets annexes (eau, assainissement…), non affichés, comme sur les fiches." : ""}
          </p>
        </section>
      </div>
    </>
  );
}
