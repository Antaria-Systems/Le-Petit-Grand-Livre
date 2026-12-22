"use server";

import { refresh } from "next/cache";
import { adminCourant } from "@/lib/admin";
import { synchroniserCourriels } from "@/lib/courriels";
import { db } from "@/lib/db";
import { deconnecter } from "@/lib/gmail";
import type { Etat } from "@/app/admin/actions";

async function exiger() {
  if (!(await adminCourant())) throw new Error("Non autorisé");
}

export async function synchroniserMaintenant(): Promise<Etat> {
  try {
    await exiger();
    const { nouveaux, retroFini } = await synchroniserCourriels(() => {}, 8);
    refresh();
    return { ok: `${nouveaux} courriel(s) copié(s)${retroFini ? "." : " ; l'historique continue de se copier tout seul (100 messages toutes les 2 minutes, plus vite en cliquant à nouveau)."}` };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}

export async function basculerTraite(_e: Etat, f: FormData): Promise<Etat> {
  try {
    await exiger();
    const id = String(f.get("id") ?? "");
    const c = await db.courriel.findUniqueOrThrow({ where: { id }, select: { traite: true } });
    await db.courriel.update({ where: { id }, data: { traite: !c.traite, traiteLe: c.traite ? null : new Date() } });
    refresh();
    return { ok: c.traite ? "Remis à traiter." : "Marqué comme traité." };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}

export async function deconnecterGmail(): Promise<Etat> {
  try {
    await exiger();
    await deconnecter();
    refresh();
    return { ok: "Gmail déconnecté ; l'accès a été révoqué chez Google. Les courriels déjà copiés restent dans la plateforme." };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) };
  }
}
