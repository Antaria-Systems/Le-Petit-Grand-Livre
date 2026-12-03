import Link from "next/link";
import { verifierAdminPage } from "@/lib/admin";
import { chercherCommunesFrance, type ResultatFrance } from "@/lib/apercu";
import { formatEntier } from "@/lib/format";

type Props = { searchParams: Promise<{ q?: string }> };

/** Recherche dans toutes les communes de France, couvertes ou non (lecture en direct, rien n'est importé). */
export default async function Explorer({ searchParams }: Props) {
  await verifierAdminPage(); // défense en profondeur (en plus du proxy et du layout)
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  let resultats: ResultatFrance[] = [];
  let erreur: string | null = null;
  if (q.length >= 2) {
    try {
      resultats = await chercherCommunesFrance(q);
    } catch {
      erreur = "geo.api.gouv.fr ne répond pas pour l'instant. Réessayez dans un moment.";
    }
  }

  return (
    <section className="section">
      <div className="conteneur">
        <h1>Explorer une commune</h1>
        <p>
          Toutes les communes de France, y compris hors des départements couverts. L&apos;aperçu lit en direct les comptes de l&apos;OFGL, le
          découpage de geo.api.gouv.fr et l&apos;Annuaire de l&apos;administration&nbsp;: rien n&apos;est importé, enregistré ni publié.
        </p>
        <form className="filtres-admin" action="/admin/explorer" role="search">
          <label className="champ">
            <span>Nom, code postal ou code Insee</span>
            <input name="q" type="search" defaultValue={q} autoFocus={!q} autoComplete="off" />
          </label>
          <button type="submit" className="bouton bouton-principal">
            Rechercher
          </button>
        </form>

        {erreur && (
          <p className="alerte alerte-attention" role="alert">
            {erreur}
          </p>
        )}
        {q.length >= 2 && !erreur && resultats.length === 0 && (
          <div className="vide">
            <strong>Aucune commune trouvée pour « {q} ».</strong>
            <p>Vérifiez l&apos;orthographe, ou essayez le code postal.</p>
          </div>
        )}
        {resultats.length > 0 && (
          <div className="carte tableau-defilant">
            <table>
              <thead>
                <tr>
                  <th>Commune</th>
                  <th>Département</th>
                  <th className="nombre">Population</th>
                  <th>Codes</th>
                  <th>Sur le site</th>
                </tr>
              </thead>
              <tbody>
                {resultats.map((r) => (
                  <tr key={r.code}>
                    <td>
                      <Link href={`/admin/explorer/${r.code}`}>{r.nom}</Link>
                    </td>
                    <td>{r.departement ? `${r.departement.nom} (${r.departement.code})` : "—"}</td>
                    <td className="nombre">{r.population !== null ? formatEntier(r.population) : "—"}</td>
                    <td className="chiffres petit">
                      {r.code}
                      {r.codesPostaux.length ? ` · ${r.codesPostaux.slice(0, 3).join(", ")}${r.codesPostaux.length > 3 ? "…" : ""}` : ""}
                    </td>
                    <td>
                      {r.couverte ? (
                        <>
                          <span className="badge badge-ok">Fiche publiée</span> <Link href={`/admin/communes/${r.code}`}>administrer</Link>
                        </>
                      ) : (
                        <span className="badge">Non couverte</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
