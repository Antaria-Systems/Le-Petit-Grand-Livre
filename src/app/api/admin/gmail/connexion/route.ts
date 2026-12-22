import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { refusAdmin } from "@/lib/admin";
import { gmailConfigure, urlAutorisation } from "@/lib/gmail";

export const dynamic = "force-dynamic";

/** Démarre la connexion Google : redirige vers l'écran de consentement (lecture seule). */
export async function GET(req: Request) {
  const refus = await refusAdmin(req);
  if (refus) return refus;
  if (!gmailConfigure()) return new Response("GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET et GMAIL_TOKEN_KEY doivent être définis dans .env", { status: 503 });
  const etat = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(urlAutorisation(etat, new URL(req.url).searchParams.get("email") ?? undefined));
  res.cookies.set("lpgl_gmail_etat", etat, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/admin/gmail", maxAge: 600 });
  return res;
}
