import type { Metadata } from "next";
import { Ico, IcoNu } from "@/components/Icones";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { accesDeSession, DOCUMENTS_VISIBLES } from "@/lib/espace-mairie";
import { formatDateCourte } from "@/lib/format";
import { CATEGORIE_DOCUMENT } from "@/lib/statuts";
import { enregistrerAvis, enregistrerCommentaire, seDeconnecter, toutValider } from "./actions";
import { FormulaireConnexion } from "./FormulaireConnexion";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Espace de validation — mairie", robots: { index: false, follow: false, nocache: true } };

export default async function EspaceMairie({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d[0-9AB]\d{3}$/.test(code)) notFound();
  const commune = await db.commune.findUnique({ where: { code }, select: { nom: true } });
  if (!commune) notFound();
  const acces = await accesDeSession(code);

  if (!acces) {
    return (
      <section className="section">
        <div className="conteneur page-centree">
          <div className="carte carte-connexion">
            <p className="surtitre">Espace réservé à la mairie</p>
            <h1>{commune.nom}</h1>
            <p>
              Cet espace permet à la mairie de relire, avant toute publication, les versions occultées des documents qu&apos;elle a transmis. Saisissez le code d&apos;accès communiqué par l&apos;association Antaria Systems.
            </p>
            <FormulaireConnexion code={code} />
          </div>
        </div>
      </section>
    );
  }

  const [documents, avis] = await Promise.all([
    db.document.findMany({
      where: { communeCode: code, ...DOCUMENTS_VISIBLES },
      select: { id: true, titre: true, categorie: true, dateDocument: true, annee: true },
      orderBy: [{ categorie: "asc" }, { dateDocument: "asc" }, { titre: "asc" }],
    }),
    db.avisMairie.findMany({ where: { accesId: acces.id } }),
  ]);
  const avisDe = new Map(avis.map((a) => [a.documentId, a]));
  const nbValides = avis.filter((a) => a.decision === "VALIDE").length;
  const nbRefuses = avis.filter((a) => a.decision === "REFUSE").length;
  const parCategorie = new Map<string, typeof documents>();
  for (const d of documents) parCategorie.set(d.categorie, [...(parCategorie.get(d.categorie) ?? []), d]);

  return (
    <section className="section">
      <div className="conteneur">
        <p className="surtitre">Espace réservé à la mairie · accès valable jusqu&apos;au {formatDateCourte(acces.expireLe)}</p>
        <h1><Ico nom="bouclier" taille={26} className="ico-grand" />{commune.nom} : documents à valider</h1>
        <div className="encart">
          <p>
            Ces documents ne sont <strong>pas publiés</strong>. Les signatures manuscrites, les coordonnées bancaires et les données personnelles y ont été masquées. Pour chaque document, ouvrez-le puis indiquez si vous acceptez sa publication sur la fiche de votre commune. <strong>Rien ne sera mis en ligne sans votre accord</strong>, et vous pouvez changer d&apos;avis à tout moment.
          </p>
          <p className="discret">
            {documents.length} document{documents.length > 1 ? "s" : ""} · {nbValides} validé{nbValides > 1 ? "s" : ""} · {nbRefuses} refusé{nbRefuses > 1 ? "s" : ""} · {documents.length - nbValides - nbRefuses} sans avis
          </p>
          <div className="boutons">
            <form action={toutValider.bind(null, code)}>
              <button type="submit" className="bouton"><IcoNu nom="coche" />Valider tous les documents sans avis</button>
            </form>
            <form action={seDeconnecter.bind(null, code)}>
              <button type="submit" className="bouton"><IcoNu nom="cadenas" />Quitter cet espace</button>
            </form>
          </div>
        </div>

        {[...parCategorie.entries()].map(([categorie, liste]) => (
          <section key={categorie} aria-label={CATEGORIE_DOCUMENT[categorie as keyof typeof CATEGORIE_DOCUMENT]}>
            <h2 className="titre-section-admin">
              {CATEGORIE_DOCUMENT[categorie as keyof typeof CATEGORIE_DOCUMENT]} ({liste.length})
            </h2>
            <ul className="liste-validation">
              {liste.map((d) => {
                const a = avisDe.get(d.id);
                return (
                  <li key={d.id} className="carte">
                    <div className="validation-tete">
                      <a href={`/verification/${code}/document/${d.id}`} target="_blank" rel="noopener noreferrer">
                        {d.titre}
                      </a>
                      <span className="discret petit">{d.dateDocument ? formatDateCourte(d.dateDocument) : d.annee ?? ""}</span>
                      {a && <span className={`badge ${a.decision === "VALIDE" ? "badge-ok" : "badge-alerte"}`}>{a.decision === "VALIDE" ? "Publication acceptée" : "À ne pas publier"}</span>}
                    </div>
                    <form action={enregistrerAvis.bind(null, code)} className="validation-form">
                      <input type="hidden" name="documentId" value={d.id} />
                      <div className="validation-choix">
                        <button type="submit" name="decision" value="VALIDE" className={`bouton ${a?.decision === "VALIDE" ? "bouton-principal" : ""}`}>
                          Je valide la publication
                        </button>
                        <button type="submit" name="decision" value="REFUSE" className={`bouton ${a?.decision === "REFUSE" ? "bouton-principal" : ""}`}>
                          Je ne souhaite pas la publication
                        </button>
                      </div>
                      <label className="champ">
                        <span className="sr-only">Commentaire sur ce document (facultatif)</span>
                        <input name="commentaire" defaultValue={a?.commentaire ?? ""} maxLength={2000} placeholder="Commentaire facultatif (ex. : masquer aussi telle mention)" />
                      </label>
                    </form>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {documents.length === 0 && <p className="vide">Aucun document n&apos;est actuellement proposé à la validation.</p>}

        <h2 className="titre-section-admin">Message à l&apos;association</h2>
        <form action={enregistrerCommentaire.bind(null, code)} className="carte validation-form">
          <label className="champ">
            <span>Votre message (facultatif)</span>
            <textarea name="commentaire" rows={4} maxLength={4000} defaultValue={acces.commentaire ?? ""} />
          </label>
          <button type="submit" className="bouton bouton-principal"><IcoNu nom="message" />Enregistrer mon message</button>
        </form>
      </div>
    </section>
  );
}
