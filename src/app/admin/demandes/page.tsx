import Link from "next/link";
import { db } from "@/lib/db";
import { situationDemande, statutAffiche } from "@/lib/demande";
import { formatJourParis } from "@/lib/demande";
import { formatDateCourte } from "@/lib/format";
import { STATUT_DEMANDE } from "@/lib/statuts";
import { verifierAdminPage } from "@/lib/admin";

type Props = { searchParams: Promise<{ statut?: string }> };

export default async function AdminDemandes({ searchParams }: Props) {
  await verifierAdminPage(); // défense en profondeur (en plus du proxy et du layout)
  const { statut } = await searchParams;
  const filtre = statut && statut in STATUT_DEMANDE ? (statut as keyof typeof STATUT_DEMANDE) : undefined;
  const [demandes, compteurs] = await Promise.all([
    db.demande.findMany({
      where: filtre ? { statut: filtre } : {},
      include: { commune: { select: { nom: true, code: true, departementCode: true } }, _count: { select: { documents: true, courriels: true } } },
      orderBy: [{ annee: "desc" }, { envoyeeLe: "desc" }],
    }),
    db.demande.groupBy({ by: ["statut"], _count: true }),
  ]);
  const aTraiter = new Map((await db.courriel.groupBy({ by: ["demandeId"], where: { traite: false, sortant: false, demandeId: { not: null } }, _count: true })).map((c) => [c.demandeId, c._count]));
  const total = compteurs.reduce((s, c) => s + c._count, 0);

  return (
    <section className="section">
      <div className="conteneur">
        <h1>Demandes CRPA / CADA</h1>
        <p className="discret">
          Pour créer une demande, ouvrez une commune depuis les <Link href="/admin/regions">territoires</Link>, onglet « Demandes ».
        </p>
        <nav className="selecteur-annee" aria-label="Filtrer par statut" style={{ marginBottom: 20 }}>
          <Link href="/admin/demandes" aria-current={!filtre ? "page" : undefined}>
            Toutes ({total})
          </Link>
          {compteurs.map((c) => (
            <Link key={c.statut} href={`/admin/demandes?statut=${c.statut}`} aria-current={filtre === c.statut ? "page" : undefined}>
              {STATUT_DEMANDE[c.statut].libelle} ({c._count})
            </Link>
          ))}
        </nav>
        {demandes.length === 0 ? (
          <div className="vide">
            <strong>Aucune demande{filtre ? " avec ce statut" : ""}.</strong>
          </div>
        ) : (
          <div className="carte tableau-defilant">
            <table>
              <thead>
                <tr>
                  <th>Commune</th>
                  <th>Année</th>
                  <th>Statut</th>
                  <th>Envoyée</th>
                  <th>Réponse attendue</th>
                  <th>CADA avant</th>
                  <th className="nombre">Documents</th>
                  <th className="nombre">Courriels</th>
                  <th>À faire</th>
                </tr>
              </thead>
              <tbody>
                {demandes.map((d) => {
                  const a = situationDemande(d);
                  const st = statutAffiche(d) ?? STATUT_DEMANDE[d.statut];
                  return (
                    <tr key={d.id}>
                      <td>
                        <Link href={`/admin/communes/${d.commune.code}?onglet=demandes#demande-${d.id}`}>{d.commune.nom}</Link>{" "}
                        <span className="discret petit">({d.commune.departementCode})</span>
                      </td>
                      <td className="chiffres">{d.annee}</td>
                      <td>
                        <span className={`badge ${st.classe}`}>{st.libelle}</span>
                      </td>
                      <td className="chiffres">{d.envoyeeLe ? formatDateCourte(d.envoyeeLe) : "—"}</td>
                      <td className="chiffres">{d.echeanceReponse ? formatJourParis(d.echeanceReponse) : "—"}</td>
                      <td className="chiffres">{d.limiteSaisineCada ? formatJourParis(d.limiteSaisineCada) : "—"}</td>
                      <td className="nombre">{d._count.documents || "—"}</td>
                      <td className="nombre">
                        {d._count.courriels ? (
                          <Link href={`/admin/communes/${d.commune.code}?onglet=demandes#demande-${d.id}`}>{d._count.courriels}</Link>
                        ) : (
                          "—"
                        )}
                        {aTraiter.get(d.id) ? <span className="badge badge-attente" style={{ marginLeft: 6 }}>{aTraiter.get(d.id)} à traiter</span> : null}
                      </td>
                      <td className="petit">{a ? <span className={`alerte alerte-${a.niveau}`}>{a.texte}</span> : d.statut === "BROUILLON" ? "Relire et envoyer" : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
