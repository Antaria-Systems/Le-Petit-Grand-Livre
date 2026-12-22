/**
 * Connexion à Gmail (lecture seule) par OAuth 2.0, sans bibliothèque externe.
 *
 * - Portée unique : gmail.readonly. Rien n'est jamais envoyé, supprimé ni modifié dans Gmail.
 * - Le jeton d'actualisation est chiffré en base (AES-256-GCM, clé GMAIL_TOKEN_KEY, distincte des autres clés).
 * - Le client OAuth (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) se crée dans la console Google Cloud ;
 *   ces valeurs ne vivent que dans le fichier .env du serveur.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "./db";

export const PORTEE_GMAIL = "https://www.googleapis.com/auth/gmail.readonly";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export const gmailConfigure = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GMAIL_TOKEN_KEY);

export const urlRedirection = () => `${(process.env.SITE_URL ?? "").replace(/\/$/, "")}/api/admin/gmail/callback`;

function cle(): Buffer {
  const k = process.env.GMAIL_TOKEN_KEY;
  if (!k) throw new Error("GMAIL_TOKEN_KEY manquante");
  return createHash("sha256").update(`gmail|${k}`).digest();
}

export function chiffrerJeton(clair: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cle(), iv);
  const d = Buffer.concat([c.update(clair, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString("base64");
}

export function dechiffrerJeton(blob: string): string {
  const b = Buffer.from(blob, "base64");
  const d = createDecipheriv("aes-256-gcm", cle(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

export function urlAutorisation(etat: string, indice?: string): string {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: urlRedirection(),
    response_type: "code",
    scope: PORTEE_GMAIL,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state: etat,
  });
  if (indice) p.set("login_hint", indice);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function jeton(corps: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; scope?: string; expires_in: number }> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", ...corps }),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(`Google a refusé la demande de jeton (${r.status}) : ${String(j.error_description ?? j.error ?? "erreur inconnue")}`);
  return j as never;
}

/** Échange le code d'autorisation, vérifie la portée et enregistre la connexion. */
export async function finaliserConnexion(code: string): Promise<string> {
  const t = await jeton({ code, grant_type: "authorization_code", redirect_uri: urlRedirection() });
  if (!t.refresh_token) throw new Error("Google n'a pas fourni de jeton d'actualisation : révoque l'accès de l'application dans le compte Google puis recommence.");
  if (!(t.scope ?? "").split(" ").includes(PORTEE_GMAIL)) throw new Error("La permission de lecture Gmail n'a pas été accordée.");
  const profil = await appel<{ emailAddress: string }>("/profile", t.access_token);
  await db.connexionGmail.upsert({
    where: { id: "principale" },
    create: { id: "principale", email: profil.emailAddress, jetonChiffre: chiffrerJeton(t.refresh_token), portees: t.scope ?? PORTEE_GMAIL },
    update: { email: profil.emailAddress, jetonChiffre: chiffrerJeton(t.refresh_token), portees: t.scope ?? PORTEE_GMAIL, derniereErreur: null },
  });
  return profil.emailAddress;
}

export async function deconnecter(): Promise<void> {
  const c = await db.connexionGmail.findUnique({ where: { id: "principale" } });
  if (!c) return;
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: dechiffrerJeton(c.jetonChiffre) }),
    });
  } catch {
    /* la suppression locale suffit si Google est injoignable */
  }
  await db.connexionGmail.delete({ where: { id: "principale" } });
}

let cache: { jeton: string; expire: number } | null = null;

export async function jetonAcces(): Promise<string> {
  if (cache && cache.expire > Date.now() + 60_000) return cache.jeton;
  const c = await db.connexionGmail.findUnique({ where: { id: "principale" } });
  if (!c) throw new Error("Gmail n'est pas connecté.");
  const t = await jeton({ grant_type: "refresh_token", refresh_token: dechiffrerJeton(c.jetonChiffre) });
  cache = { jeton: t.access_token, expire: Date.now() + t.expires_in * 1000 };
  return cache.jeton;
}

async function appel<T>(chemin: string, token?: string, essais = 5): Promise<T> {
  const t = token ?? (await jetonAcces());
  for (let i = 1; ; i++) {
    const r = await fetch(`${API}${chemin}`, { headers: { Authorization: `Bearer ${t}` } });
    if (r.ok) return (await r.json()) as T;
    if ((r.status === 429 || r.status >= 500) && i < essais) {
      // Quota par minute dépassé : on attend la minute suivante plutôt que d'échouer.
      await new Promise((ok) => setTimeout(ok, r.status === 429 ? 20_000 * i : 1500 * i));
      continue;
    }
    if (r.status === 401) cache = null;
    throw new Error(`Gmail ${r.status} : ${(await r.text()).slice(0, 300)}`);
  }
}

/* ───────────── Lecture des messages ───────────── */

type Partie = { mimeType?: string; filename?: string; headers?: { name: string; value: string }[]; body?: { size?: number; data?: string; attachmentId?: string }; parts?: Partie[] };
type MessageGmail = { id: string; threadId: string; labelIds?: string[]; internalDate: string; payload: Partie; snippet?: string };

export type Piece = { id: string; nom: string; type: string; taille: number };
export type CourrielLu = {
  gmailId: string; threadId: string; de: string; a: string; cc: string; sujet: string; date: Date; corps: string; libelles: string[]; pieces: Piece[];
};

export async function listerIds(requete: string, max = 500): Promise<string[]> {
  const ids: string[] = [];
  let page = "";
  do {
    const p = new URLSearchParams({ q: requete, maxResults: "100" });
    if (page) p.set("pageToken", page);
    const r = await appel<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${p}`);
    ids.push(...(r.messages ?? []).map((m) => m.id));
    page = r.nextPageToken ?? "";
  } while (page && ids.length < max);
  return ids.slice(0, max);
}

/** Une page d'identifiants (100 messages, du plus récent au plus ancien) et le jeton de la page suivante. */
export async function listerPage(requete: string, pageToken?: string): Promise<{ ids: string[]; suivante: string }> {
  const p = new URLSearchParams({ q: requete, maxResults: "100" });
  if (pageToken) p.set("pageToken", pageToken);
  const r = await appel<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${p}`);
  return { ids: (r.messages ?? []).map((m) => m.id), suivante: r.nextPageToken ?? "" };
}

const decoder = (d?: string) => (d ? Buffer.from(d, "base64url").toString("utf8") : "");

function enTexte(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function parcourir(p: Partie, sortie: { texte: string[]; html: string[]; pieces: Piece[] }) {
  if (p.filename && p.body?.attachmentId) {
    sortie.pieces.push({ id: p.body.attachmentId, nom: p.filename, type: p.mimeType ?? "application/octet-stream", taille: p.body.size ?? 0 });
  } else if (p.mimeType === "text/plain" && p.body?.data) sortie.texte.push(decoder(p.body.data));
  else if (p.mimeType === "text/html" && p.body?.data) sortie.html.push(decoder(p.body.data));
  for (const f of p.parts ?? []) parcourir(f, sortie);
}

export function lireMessage(m: MessageGmail): CourrielLu {
  const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? "";
  const s = { texte: [] as string[], html: [] as string[], pieces: [] as Piece[] };
  parcourir(m.payload, s);
  const corps = (s.texte.join("\n").trim() || enTexte(s.html.join("\n")) || m.snippet || "").slice(0, 200_000);
  return {
    gmailId: m.id, threadId: m.threadId, de: h("from"), a: h("to"), cc: h("cc"), sujet: h("subject") || "(sans objet)",
    date: new Date(Number(m.internalDate)), corps, libelles: m.labelIds ?? [], pieces: s.pieces,
  };
}

export async function lireCourrielGmail(id: string): Promise<CourrielLu> {
  return lireMessage(await appel<MessageGmail>(`/messages/${encodeURIComponent(id)}?format=full`));
}

export async function pieceJointe(gmailId: string, pieceId: string): Promise<Buffer> {
  const r = await appel<{ data: string }>(`/messages/${encodeURIComponent(gmailId)}/attachments/${encodeURIComponent(pieceId)}`);
  return Buffer.from(r.data, "base64url");
}

/** Recherche directe dans Gmail (syntaxe Gmail), sans rien stocker. */
export async function rechercherDirect(requete: string, max = 20): Promise<CourrielLu[]> {
  const ids = await listerIds(requete, max);
  const out: CourrielLu[] = [];
  for (const id of ids) out.push(await lireCourrielGmail(id));
  return out;
}
