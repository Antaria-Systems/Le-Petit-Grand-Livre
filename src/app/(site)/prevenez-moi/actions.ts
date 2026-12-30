"use server";

import { confirmer, desinscrire, inscrire } from "@/lib/prevenez-moi";

export type EtatAlerte = { ok?: string; erreur?: string } | null;

export async function sInscrire(_etat: EtatAlerte, f: FormData): Promise<EtatAlerte> {
  // Champ piège : invisible pour une personne, rempli par les robots.
  if (String(f.get("site") ?? "") !== "") return { ok: "Merci ! Consultez votre messagerie pour confirmer." };
  const r = await inscrire(String(f.get("email") ?? ""), String(f.get("departement") ?? "").slice(0, 3));
  if (!r.ok) return { erreur: r.message };
  return { ok: "Merci ! Un courriel de confirmation vient de vous être envoyé (pensez à vérifier vos courriers indésirables). Sans confirmation, votre adresse est supprimée sous 7 jours." };
}

export async function confirmerAlerte(jeton: string): Promise<EtatAlerte> {
  const r = await confirmer(jeton);
  return r ? { ok: `C'est confirmé : nous vous écrirons une fois, quand le département ${r.departement} sera couvert.` } : { erreur: "Ce lien n'est plus valable." };
}

export async function annulerAlerte(jeton: string): Promise<EtatAlerte> {
  const ok = await desinscrire(jeton);
  return ok ? { ok: "Votre adresse a été supprimée : vous ne recevrez plus rien de notre part." } : { erreur: "Ce lien n'est plus valable (votre adresse est peut-être déjà supprimée)." };
}
