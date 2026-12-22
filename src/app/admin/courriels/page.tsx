import Link from "next/link";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { verifierAdminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { requeteSynchro } from "@/lib/courriels";
import { formatDateHeureCourte } from "@/lib/heure";
import { gmailConfigure } from "@/lib/gmail";
import { deconnecterGmail, synchroniserMaintenant } from "./actions";

export const dynamic = "force-dynamic";
const PAGE = 50;

export default async function Courriels({ searchParams }: { searchParams: Promise<{ vue?: string; q?: string; commune?: string; page?: string; ok?: string; erreur?: string }> }) {
  await verifierAdminPage();
  const { vue = "a-traiter", q = "", commune = "", page = "1", ok, erreur } = await searchParams;
  const connexion = await db.connexionGmail.findUnique({ where: { id: "principale" }, select: { email: true, derniereSyncLe: true, derniereErreur: true } });
  const n = Math.max(1, Number(page) || 1);
  const where = {
    ...(vue === "a-traiter" ? { traite: false, sortant: false, plateforme: true } : vue === "plateforme" ? { plateforme: true } : vue === "envoyes" ? { sortant: true } : {}),
    ...(commune ? { communeCode: commune } : {}),
    ...(q ? { OR: [{ sujet: { contains: q, mode: "insensitive" as const } }, { de: { contains: q, mode: "insensitive" as const } }, { corps: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const [liste, total, aTraiter] = await Promise.all([
    db.courriel.findMany({ where, orderBy: { date: "desc" }, skip: (n - 1) * PAGE, take: PAGE, include: { commune: { select: { nom: true, code: true } } } }),
    db.courriel.count({ where }),
    db.courriel.count({ where: { traite: false, sortant: false, plateforme: true } }),
  ]);
  const lien = (extra: Record<string, string>) => `/admin/courriels?${new URLSearchParams({ vue, q, commune, ...extra })}`;

  return (
    <section className="section">
      <div className="conteneur">
        <div className="bloc-titre">
          <h1 style={{ margin: 0 }}>Courriels</h1>
        </div>
        {ok && <p className="badge badge-ok message-formulaire" role="status">{ok}</p>}
        {erreur && <p className="badge badge-alerte message-formulaire" role="alert">{erreur}</p>}

        <div className="carte" style={{ marginBottom: 18 }}>
          <h2 className="titre-carte">Connexion Gmail (lecture seule)</h2>
          {!gmailConfigure() ? (
            <p className="petit">Non configurée : ajoute <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code> et <code>GMAIL_TOKEN_KEY</code> dans le fichier <code>.env</code> du serveur, puis redéploie.</p>
          ) : !connexion ? (
            <p>
              <a className="bouton bouton-principal" href="/api/admin/gmail/connexion">Connecter Google</a>
            </p>
          ) : (
            <>
              <p className="petit">
                Connecté en tant que <strong>{connexion.email}</strong>
                {connexion.derniereSyncLe ? ` · dernière synchronisation ${formatDateHeureCourte(connexion.derniereSyncLe)}` : " · pas encore synchronisé"}.
                {" "}Toute la boîte est copiée ici (hors brouillons, spam et corbeille) ; « À traiter » et « Plateforme » ne montrent que les échanges de la plateforme.
              </p>
              {connexion.derniereErreur && <p className="badge badge-alerte">Dernière erreur : {connexion.derniereErreur}</p>}
              <details className="petit"><summary>Requête de synchronisation</summary><code>{requeteSynchro()}</code></details>
              <div className="boutons">
                <FormulaireAction action={synchroniserMaintenant}><button type="submit" className="bouton">Synchroniser maintenant</button></FormulaireAction>
                <FormulaireAction action={deconnecterGmail}><button type="submit" className="bouton" data-confirmation="Déconnecter Gmail et révoquer l'accès chez Google ?">Déconnecter</button></FormulaireAction>
              </div>
            </>
          )}
        </div>

        <nav className="onglets" aria-label="Vue">
          <Link href={lien({ vue: "a-traiter", page: "1" })} aria-current={vue === "a-traiter" ? "page" : undefined}>À traiter <span className="puce-compte">{aTraiter}</span></Link>
          <Link href={lien({ vue: "plateforme", page: "1" })} aria-current={vue === "plateforme" ? "page" : undefined}>Plateforme</Link>
          <Link href={lien({ vue: "tous", page: "1" })} aria-current={vue === "tous" ? "page" : undefined}>Toute la boîte</Link>
          <Link href={lien({ vue: "envoyes", page: "1" })} aria-current={vue === "envoyes" ? "page" : undefined}>Envoyés</Link>
        </nav>
        <form method="get" className="boutons" style={{ margin: "12px 0" }}>
          <input type="hidden" name="vue" value={vue} />
          <input name="q" defaultValue={q} placeholder="Rechercher (objet, expéditeur, texte)" style={{ minWidth: 280 }} />
          <input name="commune" defaultValue={commune} placeholder="Code INSEE" size={7} />
          <button className="bouton" type="submit">Filtrer</button>
        </form>

        <div className="carte tableau-defilant">
          {liste.length === 0 ? (
            <p>Aucun courriel.</p>
          ) : (
            <table>
              <thead><tr><th>Date</th><th>De</th><th>Objet</th><th>Commune</th><th>PJ</th></tr></thead>
              <tbody>
                {liste.map((c) => (
                  <tr key={c.id} style={c.traite ? { opacity: 0.65 } : undefined}>
                    <td className="chiffres petit">{formatDateHeureCourte(c.date)}</td>
                    <td className="petit">{c.sortant ? <span className="discret">→ {c.a.slice(0, 40)}</span> : c.de.replace(/<.*>/, "").trim().slice(0, 40) || c.de.slice(0, 40)}</td>
                    <td><Link href={`/admin/courriels/${c.id}`}>{c.sujet}</Link></td>
                    <td className="petit">{c.commune ? <Link href={`/admin/communes/${c.commune.code}`}>{c.commune.nom}</Link> : "—"}</td>
                    <td className="nombre">{(c.pieces as unknown[]).length || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <p className="discret petit">
          {total} courriel(s)
          {n > 1 && <> · <Link href={lien({ page: String(n - 1) })}>← précédent</Link></>}
          {n * PAGE < total && <> · <Link href={lien({ page: String(n + 1) })}>suivant →</Link></>}
        </p>
      </div>
    </section>
  );
}
