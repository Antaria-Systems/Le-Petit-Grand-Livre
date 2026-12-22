import Link from "next/link";
import { notFound } from "next/navigation";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { verifierAdminPage } from "@/lib/admin";
import { nomExpediteur, separerCitation, sujetPropre } from "@/lib/conversation";
import { db } from "@/lib/db";
import type { Piece } from "@/lib/gmail";
import { formatDateHeure } from "@/lib/heure";
import { basculerTraite } from "../actions";

export const dynamic = "force-dynamic";

const taille = (o: number) => (o > 1e6 ? `${(o / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1e3))} ko`);

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  await verifierAdminPage();
  const { id } = await params;
  const courant = await db.courriel.findUnique({ where: { id }, select: { threadId: true } });
  if (!courant) notFound();
  const messages = await db.courriel.findMany({ where: { threadId: courant.threadId }, orderBy: { date: "asc" }, include: { commune: { select: { nom: true, code: true } }, demande: { select: { id: true, annee: true } } } });
  const commune = messages.find((m) => m.commune)?.commune ?? null;
  const demande = messages.find((m) => m.demande)?.demande ?? null;
  const entrants = messages.filter((m) => !m.sortant);
  const toutTraite = entrants.length > 0 && entrants.every((m) => m.traite);
  const sujet = sujetPropre(messages[messages.length - 1].sujet);

  return (
    <section className="section">
      <div className="conteneur">
        <p><Link href="/admin/courriels">← Courriels</Link></p>
        <div className="bloc-titre">
          <div>
            <h1 style={{ margin: 0 }}>{sujet}</h1>
            <p className="discret petit" style={{ margin: "6px 0 0" }}>
              {messages.length} message{messages.length > 1 ? "s" : ""}
              {commune && <> · <Link href={`/admin/communes/${commune.code}?onglet=infos`}>{commune.nom}</Link></>}
              {commune && demande && <> · <Link href={`/admin/communes/${commune.code}?onglet=demandes#demande-${demande.id}`}>Demande CRPA {demande.annee}</Link></>}
            </p>
          </div>
          {entrants.length > 0 && (
            <FormulaireAction action={basculerTraite}>
              <input type="hidden" name="threadId" value={courant.threadId} />
              <button type="submit" className="bouton">{toutTraite ? "Remettre à traiter" : "Marquer comme traité"}</button>
            </FormulaireAction>
          )}
        </div>

        <ol className="conv-fil">
          {messages.map((m) => {
            const { nouveau, cite } = separerCitation(m.corps);
            const pieces = m.pieces as Piece[];
            return (
              <li key={m.id} id={`m-${m.id}`} className={`conv-message ${m.sortant ? "sortant" : "entrant"}${m.id === id ? " courant" : ""}`}>
                <header className="conv-entete">
                  <strong>{m.sortant ? "Le Petit Grand Livre" : nomExpediteur(m.de)}</strong>
                  <span className="discret petit">{m.sortant ? `→ ${m.a.slice(0, 80)}` : m.de.includes("<") ? m.de.slice(m.de.indexOf("<")) : ""}</span>
                  <time className="discret petit chiffres" dateTime={m.date.toISOString()}>{formatDateHeure(m.date)}</time>
                  {!m.sortant && !m.traite && <span className="badge badge-attente">à traiter</span>}
                </header>
                {m.sujet !== messages[0].sujet && <p className="conv-objet petit discret">Objet : {m.sujet}</p>}
                <div className="conv-corps">{nouveau || "(message vide)"}</div>
                {cite && (
                  <details className="conv-cite">
                    <summary className="petit">Afficher le message cité</summary>
                    <div className="conv-corps discret">{cite}</div>
                  </details>
                )}
                {pieces.length > 0 && (
                  <ul className="conv-pj petit">
                    {pieces.map((p, i) => (
                      <li key={p.id}>📎 <a href={`/api/admin/gmail/pj/${m.id}/${i}`}>{p.nom}</a> <span className="discret">({taille(p.taille)})</span></li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
