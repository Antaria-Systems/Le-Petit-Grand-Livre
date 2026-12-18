import { db } from "@/lib/db";
import { accesDeSession, DOCUMENTS_VISIBLES } from "@/lib/espace-mairie";
import { lirePublic } from "@/lib/stockage";
import { normaliser } from "@/lib/texte";

/**
 * Version OCCULTÉE d'un document, pour la mairie authentifiée uniquement (jamais l'original).
 * Aucune mise en cache, aucune indexation.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  const interdit = new Response("Accès refusé", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  const acces = await accesDeSession(code);
  if (!acces) return interdit;
  const doc = await db.document.findFirst({
    where: { id, communeCode: code, ...DOCUMENTS_VISIBLES },
    select: { cheminPublic: true, titre: true },
  });
  if (!doc?.cheminPublic) return interdit;
  const pdf = await lirePublic(doc.cheminPublic);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${normaliser(doc.titre).replace(/ /g, "-").slice(0, 80)}.pdf"`,
      "Content-Length": String(pdf.length),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, noarchive",
    },
  });
}
