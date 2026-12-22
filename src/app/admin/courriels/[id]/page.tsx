import Link from "next/link";
import { notFound } from "next/navigation";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { verifierAdminPage } from "@/lib/admin";
import { nomExpediteur, separerCitation, sujetPropre } from "@/lib/conversation";
import { db } from "@/lib/db";
import type { Piece } from "@/lib/gmail";
import { formatDateHeure } from "@/lib/heure";
import { STATUT_DEMANDE } from "@/lib/statuts";
import { formatJourParis } from "@/lib/demande";
import { basculerTraite, changerStatutDemande, detacherCommune, importerPieces, journaliserConversation, rattacherCommune } from "../actions";

export const dynamic = "force-dynamic";

const taille = (o: number) => (o > 1e6 ? `${(o / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1e3))} ko`);

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  await verifierAdminPage();
  const { id } = await params;
  const courant = await db.courriel.findUnique({ where: { id }, select: { threadId: true } });
  if (!courant) notFound();
  const messages = await db.courriel.findMany({ where: { threadId: courant.threadId }, orderBy: { date: "asc" }, include: { commune: { select: { nom: true, code: true } }, demande: { select: { id: true, annee: true, statut: true, envoyeeLe: true, echeanceReponse: true, limiteSaisineCada: true, _count: { select: { documents: true } } } } } });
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

        <div className="conv-mise-en-page">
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
                  <div className="conv-pj-bloc">
                  <ul className="conv-pj petit">
                    {pieces.map((p, i) => (
                      <li key={p.id}>📎 <a href={`/api/admin/gmail/pj/${m.id}/${i}`}>{p.nom}</a> <span className="discret">({taille(p.taille)})</span></li>
                    ))}
                  </ul>
                  {commune && (
                    <FormulaireAction action={importerPieces}>
                      <input type="hidden" name="courrielId" value={m.id} />
                      <button type="submit" className="bouton petit" data-confirmation="Importer les pièces jointes comme documents reçus de la commune ?">Importer comme documents reçus</button>
                    </FormulaireAction>
                  )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <aside className="conv-lateral">
          <div className="carte">
            <h2 className="titre-carte">Commune</h2>
            {commune ? (
              <>
                <p style={{ margin: "0 0 8px" }}><Link href={`/admin/communes/${commune.code}?onglet=infos`}><strong>{commune.nom}</strong></Link> <span className="discret petit">({commune.code})</span></p>
                <FormulaireAction action={detacherCommune}>
                  <input type="hidden" name="threadId" value={courant.threadId} />
                  <button type="submit" className="bouton bouton-discret" data-confirmation="Détacher cette conversation de la commune ?">Détacher</button>
                </FormulaireAction>
              </>
            ) : (
              <FormulaireAction action={rattacherCommune}>
                <input type="hidden" name="threadId" value={courant.threadId} />
                <p className="petit discret" style={{ marginTop: 0 }}>Cette conversation n&apos;est liée à aucune commune.</p>
                <label className="champ"><span>Code INSEE ou nom exact</span><input name="commune" required placeholder="11189 ou Laprade" /></label>
                <button type="submit" className="bouton">Rattacher</button>
              </FormulaireAction>
            )}
          </div>

          {commune && (
            <div className="carte">
              <h2 className="titre-carte">Demande CRPA</h2>
              {demande ? (
                <>
                  <p style={{ margin: "0 0 8px" }}>
                    <Link href={`/admin/communes/${commune.code}?onglet=demandes#demande-${demande.id}`}><strong>Demande {demande.annee}</strong></Link>{" "}
                    <span className={`badge ${STATUT_DEMANDE[demande.statut].classe}`}>{STATUT_DEMANDE[demande.statut].libelle}</span>
                  </p>
                  <dl className="dl-admin dl-ligne petit">
                    <dt>Envoyée le</dt><dd>{demande.envoyeeLe ? formatJourParis(demande.envoyeeLe) : "—"}</dd>
                    <dt>Réponse avant le</dt><dd>{demande.echeanceReponse ? formatJourParis(demande.echeanceReponse) : "—"}</dd>
                    <dt>Documents reçus</dt><dd>{demande._count.documents}</dd>
                  </dl>
                  <FormulaireAction action={changerStatutDemande}>
                    <input type="hidden" name="demandeId" value={demande.id} />
                    <label className="champ">
                      <span>Changer le statut</span>
                      <select name="statut" defaultValue={demande.statut}>
                        {(Object.keys(STATUT_DEMANDE) as (keyof typeof STATUT_DEMANDE)[]).filter((k) => k !== "BROUILLON").map((k) => (
                          <option key={k} value={k}>{STATUT_DEMANDE[k].libelle}</option>
                        ))}
                      </select>
                    </label>
                    <button type="submit" className="bouton">Enregistrer</button>
                  </FormulaireAction>
                  <FormulaireAction action={journaliserConversation}>
                    <input type="hidden" name="threadId" value={courant.threadId} />
                    <button type="submit" className="bouton" style={{ marginTop: 10 }}>Ajouter la conversation au journal</button>
                  </FormulaireAction>
                </>
              ) : (
                <p className="petit discret" style={{ margin: 0 }}>Cette commune n&apos;a pas encore de demande CRPA.</p>
              )}
            </div>
          )}
        </aside>
        </div>
      </div>
    </section>
  );
}
