"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { accesDeSession, DOCUMENTS_VISIBLES, fermerSession, ouvrirSession, verifierConnexion } from "@/lib/espace-mairie";
import { createId } from "@/lib/id";

export type EtatConnexion = { erreur?: string } | null;

const codeValide = z.string().regex(/^\d[0-9AB]\d{3}$/);

export async function seConnecter(code: string, _etat: EtatConnexion, formulaire: FormData): Promise<EtatConnexion> {
  if (!codeValide.safeParse(code).success) return { erreur: "Adresse incorrecte." };
  const mdp = String(formulaire.get("mdp") ?? "").slice(0, 64);
  const r = await verifierConnexion(code, mdp);
  if (!r.ok) return { erreur: r.message };
  await ouvrirSession(r.accesId);
  redirect(`/verification/${code}`);
}

export async function seDeconnecter(code: string) {
  await fermerSession();
  redirect(`/verification/${code}`);
}

const avisSchema = z.object({
  documentId: z.string().min(5).max(64),
  decision: z.enum(["VALIDE", "REFUSE"]),
  commentaire: z.string().trim().max(2000).optional(),
});

/** Enregistre l'avis de la mairie sur un document (modifiable à tout moment). */
export async function enregistrerAvis(code: string, formulaire: FormData) {
  const acces = await accesDeSession(code);
  if (!acces) redirect(`/verification/${code}`);
  const d = avisSchema.parse({
    documentId: formulaire.get("documentId"),
    decision: formulaire.get("decision"),
    commentaire: String(formulaire.get("commentaire") ?? ""),
  });
  const doc = await db.document.findFirst({ where: { id: d.documentId, communeCode: code, ...DOCUMENTS_VISIBLES }, select: { id: true } });
  if (!doc) return;
  await db.avisMairie.upsert({
    where: { accesId_documentId: { accesId: acces.id, documentId: doc.id } },
    create: { id: createId(), accesId: acces.id, documentId: doc.id, decision: d.decision, commentaire: d.commentaire || null },
    update: { decision: d.decision, commentaire: d.commentaire || null },
  });
  revalidatePath(`/verification/${code}`);
}

/** « Je valide tous les documents sans avis » : pratique, mais jamais au-dessus d'un avis déjà donné. */
export async function toutValider(code: string) {
  const acces = await accesDeSession(code);
  if (!acces) redirect(`/verification/${code}`);
  const docs = await db.document.findMany({ where: { communeCode: code, ...DOCUMENTS_VISIBLES }, select: { id: true } });
  const existants = new Set((await db.avisMairie.findMany({ where: { accesId: acces.id }, select: { documentId: true } })).map((a) => a.documentId));
  const nouveaux = docs.filter((d) => !existants.has(d.id));
  if (nouveaux.length)
    await db.avisMairie.createMany({ data: nouveaux.map((d) => ({ id: createId(), accesId: acces.id, documentId: d.id, decision: "VALIDE" as const, commentaire: null })) });
  revalidatePath(`/verification/${code}`);
}

export async function enregistrerCommentaire(code: string, formulaire: FormData) {
  const acces = await accesDeSession(code);
  if (!acces) redirect(`/verification/${code}`);
  const texte = String(formulaire.get("commentaire") ?? "").trim().slice(0, 4000);
  await db.accesMairie.update({ where: { id: acces.id }, data: { commentaire: texte || null } });
  revalidatePath(`/verification/${code}`);
}
