import { refusAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { pieceJointe, type Piece } from "@/lib/gmail";

export const dynamic = "force-dynamic";

/** Télécharge une pièce jointe directement depuis Gmail (non stockée par la plateforme). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const refus = await refusAdmin(req);
  if (refus) return refus;
  const { id, n } = await params;
  const c = await db.courriel.findUnique({ where: { id }, select: { gmailId: true, pieces: true } });
  const piece = (c?.pieces as Piece[] | undefined)?.[Number(n)];
  if (!c || !piece) return new Response("Introuvable", { status: 404 });
  const data = await pieceJointe(c.gmailId, piece.id);
  const nom = piece.nom.replace(/[^\w.\- ()]/g, "_");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": piece.type === "application/pdf" ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": `attachment; filename="${nom}"; filename*=UTF-8''${encodeURIComponent(piece.nom)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
