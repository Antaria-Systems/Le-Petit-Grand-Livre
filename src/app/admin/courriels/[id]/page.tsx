import Link from "next/link";
import { notFound } from "next/navigation";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { verifierAdminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { formatDateHeure } from "@/lib/heure";
import type { Piece } from "@/lib/gmail";
import { basculerTraite } from "../actions";

export const dynamic = "force-dynamic";

const taille = (o: number) => (o > 1e6 ? `${(o / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1e3))} ko`);

export default async function CourrielDetail({ params }: { params: Promise<{ id: string }> }) {
  await verifierAdminPage();
  const { id } = await params;
  const c = await db.courriel.findUnique({ where: { id }, include: { commune: { select: { nom: true, code: true } } } });
  if (!c) notFound();
  const fil = await db.courriel.findMany({ where: { threadId: c.threadId, NOT: { id: c.id } }, orderBy: { date: "asc" }, select: { id: true, date: true, sujet: true, sortant: true, de: true } });
  const pieces = c.pieces as Piece[];
  return (
    <section className="section">
      <div className="conteneur">
        <p><Link href="/admin/courriels">← Courriels</Link></p>
        <div className="bloc-titre">
          <h1 style={{ margin: 0 }}>{c.sujet}</h1>
          <FormulaireAction action={basculerTraite}>
            <input type="hidden" name="id" value={c.id} />
            <button type="submit" className="bouton">{c.traite ? "Remettre à traiter" : "Marquer comme traité"}</button>
          </FormulaireAction>
        </div>
        <div className="carte">
          <dl className="petit" style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", margin: "0 0 16px" }}>
            <dt className="discret">De</dt><dd style={{ margin: 0 }}>{c.de}</dd>
            <dt className="discret">À</dt><dd style={{ margin: 0 }}>{c.a}</dd>
            {c.cc && (<><dt className="discret">Cc</dt><dd style={{ margin: 0 }}>{c.cc}</dd></>)}
            <dt className="discret">Date</dt><dd style={{ margin: 0 }}>{formatDateHeure(c.date)}</dd>
            <dt className="discret">Commune</dt><dd style={{ margin: 0 }}>{c.commune ? <Link href={`/admin/communes/${c.commune.code}?onglet=demandes`}>{c.commune.nom}</Link> : "non reconnue"}</dd>
          </dl>
          {pieces.length > 0 && (
            <ul className="petit">
              {pieces.map((p, i) => (
                <li key={p.id}><a href={`/api/admin/gmail/pj/${c.id}/${i}`}>{p.nom}</a> <span className="discret">({taille(p.taille)})</span></li>
              ))}
            </ul>
          )}
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontFamily: "inherit", margin: 0 }}>{c.corps}</pre>
        </div>
        {fil.length > 0 && (
          <div className="carte" style={{ marginTop: 18 }}>
            <h2 className="titre-carte">Même conversation</h2>
            <ul className="petit">
              {fil.map((f) => (
                <li key={f.id}><Link href={`/admin/courriels/${f.id}`}>{formatDateHeure(f.date)} · {f.sortant ? "envoyé" : f.de.slice(0, 40)} · {f.sujet}</Link></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
