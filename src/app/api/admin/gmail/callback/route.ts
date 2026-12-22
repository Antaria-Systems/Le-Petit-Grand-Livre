import { NextResponse } from "next/server";
import { refusAdmin } from "@/lib/admin";
import { site } from "@/lib/config";
import { synchroniserCourriels } from "@/lib/courriels";
import { finaliserConnexion } from "@/lib/gmail";

export const dynamic = "force-dynamic";

/** Retour de Google : vérifie l'état anti-falsification, enregistre le jeton chiffré, lance une première synchronisation. */
export async function GET(req: Request) {
  const refus = await refusAdmin(req);
  if (refus) return refus;
  const u = new URL(req.url);
  const retour = (m: string, ok = false) => {
    const r = NextResponse.redirect(`${site.url}/admin/courriels?${ok ? "ok" : "erreur"}=${encodeURIComponent(m)}`);
    r.cookies.delete({ name: "lpgl_gmail_etat", path: "/api/admin/gmail" });
    return r;
  };
  const attendu = req.headers.get("cookie")?.match(/lpgl_gmail_etat=([^;]+)/)?.[1];
  if (!attendu || attendu !== u.searchParams.get("state")) return retour("État de connexion invalide, recommence.");
  if (u.searchParams.get("error")) return retour(`Google a refusé : ${u.searchParams.get("error")}`);
  const code = u.searchParams.get("code");
  if (!code) return retour("Réponse de Google incomplète.");
  try {
    const email = await finaliserConnexion(code);
    void synchroniserCourriels().catch(() => {});
    return retour(`Gmail connecté (${email}), lecture seule.`, true);
  } catch (e) {
    return retour(e instanceof Error ? e.message : "Connexion impossible.");
  }
}
