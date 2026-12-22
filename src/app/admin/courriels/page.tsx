import Link from "next/link";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { verifierAdminPage } from "@/lib/admin";
import { nomExpediteur, sujetPropre } from "@/lib/conversation";
import { requeteSynchro } from "@/lib/courriels";
import { db } from "@/lib/db";
import { gmailConfigure } from "@/lib/gmail";
import { formatDateHeureCourte } from "@/lib/heure";
import { Prisma } from "../../../generated/prisma/client";
import { deconnecterGmail, synchroniserMaintenant } from "./actions";

export const dynamic = "force-dynamic";
const PAGE = 40;

type Fil = {
  threadId: string; dernier: Date; n: number; a_traiter: number; avec_pj: number; commune: string | null; commune_nom: string | null;
  id: string; sujet: string; de: string; sortant: boolean; extrait: string;
};

export default async function Courriels({ searchParams }: { searchParams: Promise<{ vue?: string; q?: string; commune?: string; page?: string; ok?: string; erreur?: string }> }) {
  await verifierAdminPage();
  const { vue = "a-traiter", q = "", commune = "", page = "1", ok, erreur } = await searchParams;
  const connexion = await db.connexionGmail.findUnique({ where: { id: "principale" }, select: { email: true, derniereSyncLe: true, derniereErreur: true } });
  const n = Math.max(1, Number(page) || 1);
  const codeCommune = /^\d[0-9AB]\d{3}$/.test(commune) ? commune : "";

  const filtres: Prisma.Sql[] = [];
  if (q.trim()) {
    const m = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
    filtres.push(Prisma.sql`("sujet" ILIKE ${m} OR "de" ILIKE ${m} OR "a" ILIKE ${m} OR "corps" ILIKE ${m})`);
  }
  if (codeCommune) filtres.push(Prisma.sql`"communeCode" = ${codeCommune}`);
  const dansFiltre = filtres.length ? Prisma.sql`WHERE "threadId" IN (SELECT "threadId" FROM "Courriel" WHERE ${Prisma.join(filtres, " AND ")})` : Prisma.empty;
  const having = vue === "a-traiter" ? Prisma.sql`HAVING count(*) FILTER (WHERE NOT traite AND NOT sortant) > 0` : Prisma.empty;
  const fils = Prisma.sql`SELECT "threadId", max(date) AS dernier, count(*)::int AS n, (count(*) FILTER (WHERE NOT traite AND NOT sortant))::int AS a_traiter,
      (count(*) FILTER (WHERE jsonb_array_length(pieces) > 0))::int AS avec_pj, max("communeCode") AS commune
    FROM "Courriel" ${dansFiltre} GROUP BY "threadId" ${having}`;

  const [liste, totalLignes, aTraiter] = await Promise.all([
    db.$queryRaw<Fil[]>`
      SELECT f.*, c.nom AS commune_nom, l.id, l.sujet, l.de, l.sortant, left(l.corps, 180) AS extrait
      FROM (${fils} ORDER BY dernier DESC LIMIT ${PAGE} OFFSET ${(n - 1) * PAGE}) f
      JOIN LATERAL (SELECT id, sujet, de, sortant, corps FROM "Courriel" WHERE "threadId" = f."threadId" ORDER BY date DESC LIMIT 1) l ON true
      LEFT JOIN "Commune" c ON c.code = f.commune
      ORDER BY f.dernier DESC`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (${fils}) t`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 FROM "Courriel" GROUP BY "threadId" HAVING count(*) FILTER (WHERE NOT traite AND NOT sortant) > 0) t`,
  ]);
  const total = totalLignes[0]?.n ?? 0;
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
            <p><a className="bouton bouton-principal" href="/api/admin/gmail/connexion">Connecter Google</a></p>
          ) : (
            <>
              <p className="petit">
                Connecté en tant que <strong>{connexion.email}</strong>
                {connexion.derniereSyncLe ? ` · dernière synchronisation ${formatDateHeureCourte(connexion.derniereSyncLe)}` : " · pas encore synchronisé"}.
                {" "}Seuls les échanges de la plateforme sont copiés (objets « communication de documents administratifs » ou « CRPA », refus de livraison, adresse de contact).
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
          <Link href={lien({ vue: "a-traiter", page: "1" })} aria-current={vue === "a-traiter" ? "page" : undefined}>À traiter <span className="puce-compte">{aTraiter[0]?.n ?? 0}</span></Link>
          <Link href={lien({ vue: "toutes", page: "1" })} aria-current={vue !== "a-traiter" ? "page" : undefined}>Toutes les conversations</Link>
        </nav>
        <form method="get" className="boutons" style={{ margin: "12px 0" }}>
          <input type="hidden" name="vue" value={vue} />
          <input name="q" defaultValue={q} placeholder="Rechercher (objet, expéditeur, texte)" style={{ minWidth: 280 }} />
          <input name="commune" defaultValue={commune} placeholder="Code INSEE" size={7} />
          <button className="bouton" type="submit">Filtrer</button>
        </form>

        {liste.length === 0 ? (
          <div className="carte"><p style={{ margin: 0 }}>{vue === "a-traiter" ? "Rien à traiter. 🎉" : "Aucune conversation."}</p></div>
        ) : (
          <ul className="conv-liste">
            {liste.map((c) => (
              <li key={c.threadId} className={c.a_traiter > 0 ? "conv-ligne non-traite" : "conv-ligne"}>
                <Link href={`/admin/courriels/${c.id}`} className="conv-lien">
                  <span className="conv-haut">
                    <strong className="conv-sujet">{sujetPropre(c.sujet)}</strong>
                    <span className="conv-date chiffres">{formatDateHeureCourte(new Date(c.dernier))}</span>
                  </span>
                  <span className="conv-meta petit">
                    {c.commune_nom && <span className="badge">{c.commune_nom}</span>}
                    <span>{c.sortant ? "Nous : " : `${nomExpediteur(c.de)} : `}<span className="discret">{c.extrait.replace(/\s+/g, " ").slice(0, 110)}</span></span>
                  </span>
                  <span className="conv-pied petit">
                    <span>{c.n} message{c.n > 1 ? "s" : ""}</span>
                    {c.avec_pj > 0 && <span>📎 pièces jointes</span>}
                    {c.a_traiter > 0 && <span className="badge badge-attente">{c.a_traiter} à traiter</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="discret petit">
          {total} conversation(s)
          {n > 1 && <> · <Link href={lien({ page: String(n - 1) })}>← précédentes</Link></>}
          {n * PAGE < total && <> · <Link href={lien({ page: String(n + 1) })}>suivantes →</Link></>}
        </p>
      </div>
    </section>
  );
}
