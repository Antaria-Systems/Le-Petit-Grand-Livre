/**
 * Espace de validation par la mairie : accès protégé par un mot de passe propre à chaque commune,
 * valable un temps limité. La mairie y consulte les versions OCCULTÉES (jamais les originaux) des
 * documents qu'elle a transmis, encore hors ligne, et dit lesquels peuvent être publiés.
 *
 * Sécurité : mot de passe de 16 caractères tirés au hasard (≈ 80 bits), stocké haché (scrypt) ;
 * cinq échecs bloquent l'accès quinze minutes ; session signée (HMAC), limitée à 8 h ; accès révocable.
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { createId } from "./id";

export const COOKIE_MAIRIE = "lpgl_mairie";
export const DUREE_SESSION_MS = 8 * 3600_000;
export const DUREE_ACCES_JOURS = 30;
const ECHECS_MAX = 5;
const BLOCAGE_MS = 15 * 60_000;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET manquant");
  return s;
}

/** « K7QM-X2PD-R9TF-W4HC » */
export function genererMotDePasse(): string {
  const octets = randomBytes(16);
  const car = Array.from(octets, (b) => ALPHABET[b % ALPHABET.length]);
  return [0, 4, 8, 12].map((i) => car.slice(i, i + 4).join("")).join("-");
}

const normaliserMdp = (m: string) => m.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function hacherMotDePasse(mdp: string): string {
  const sel = randomBytes(16);
  const h = scryptSync(normaliserMdp(mdp), sel, 32);
  return `scrypt$${sel.toString("base64")}$${h.toString("base64")}`;
}

function motDePasseValide(mdp: string, hash: string): boolean {
  const [type, sel, h] = hash.split("$");
  if (type !== "scrypt" || !sel || !h) return false;
  const attendu = Buffer.from(h, "base64");
  const calcule = scryptSync(normaliserMdp(mdp), Buffer.from(sel, "base64"), attendu.length);
  return timingSafeEqual(attendu, calcule);
}

const signer = (donnees: string) => createHmac("sha256", secret()).update(donnees).digest("base64url");

export type ResultatConnexion = { ok: true; accesId: string } | { ok: false; message: string };

/** Vérifie le mot de passe contre l'accès actif de la commune (avec blocage après plusieurs échecs). */
export async function verifierConnexion(communeCode: string, mdp: string): Promise<ResultatConnexion> {
  const maintenant = new Date();
  const acces = await db.accesMairie.findFirst({
    where: { communeCode, revoqueLe: null, expireLe: { gt: maintenant } },
    orderBy: { creeLe: "desc" },
  });
  const refus = { ok: false as const, message: "Code d'accès incorrect, expiré ou accès verrouillé." };
  if (!acces) return refus;
  if (acces.bloqueJusqua && acces.bloqueJusqua > maintenant) {
    return { ok: false, message: "Trop de tentatives : réessayez dans quelques minutes." };
  }
  if (!motDePasseValide(mdp, acces.hashMdp)) {
    const echecs = acces.echecs + 1;
    await db.accesMairie.update({
      where: { id: acces.id },
      data: echecs >= ECHECS_MAX ? { echecs: 0, bloqueJusqua: new Date(maintenant.getTime() + BLOCAGE_MS) } : { echecs },
    });
    return refus;
  }
  await db.accesMairie.update({ where: { id: acces.id }, data: { echecs: 0, bloqueJusqua: null, derniereVisiteLe: maintenant } });
  return { ok: true, accesId: acces.id };
}

export async function ouvrirSession(accesId: string) {
  const exp = Date.now() + DUREE_SESSION_MS;
  const donnees = `${accesId}.${exp}`;
  (await cookies()).set(COOKIE_MAIRIE, `${donnees}.${signer(donnees)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/verification",
    maxAge: DUREE_SESSION_MS / 1000,
  });
}

export async function fermerSession() {
  (await cookies()).delete({ name: COOKIE_MAIRIE, path: "/verification" });
}

/** L'accès de la session, s'il concerne bien cette commune et est encore valable. */
export async function accesDeSession(communeCode: string) {
  const brut = (await cookies()).get(COOKIE_MAIRIE)?.value;
  if (!brut) return null;
  const [accesId, exp, sig] = brut.split(".");
  if (!accesId || !exp || !sig) return null;
  const attendu = signer(`${accesId}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(attendu);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  const acces = await db.accesMairie.findUnique({ where: { id: accesId } });
  if (!acces || acces.communeCode !== communeCode || acces.revoqueLe || acces.expireLe < new Date()) return null;
  return acces;
}

/** Documents que la mairie peut consulter : versions occultées prêtes, publiées ou non. */
export const DOCUMENTS_VISIBLES = { statut: { in: ["OCCULTE", "PUBLIE"] as ("OCCULTE" | "PUBLIE")[] }, cheminPublic: { not: null } } as const;

export async function creerAcces(communeCode: string): Promise<{ id: string; motDePasse: string; expireLe: Date }> {
  const motDePasse = genererMotDePasse();
  const expireLe = new Date(Date.now() + DUREE_ACCES_JOURS * 86_400_000);
  // Un nouvel accès remplace les précédents.
  await db.accesMairie.updateMany({ where: { communeCode, revoqueLe: null }, data: { revoqueLe: new Date() } });
  const acces = await db.accesMairie.create({ data: { id: createId(), communeCode, hashMdp: hacherMotDePasse(motDePasse), expireLe } });
  return { id: acces.id, motDePasse, expireLe };
}
