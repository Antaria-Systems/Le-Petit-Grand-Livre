/**
 * Passerelle de traitement déporté (OCR sur un poste de confiance, ici le PC du président).
 *
 *   PC  ──mTLS (port 8443)──►  passerelle  ◄──HTTP interne (réseau « backend »)──  worker
 *
 * Elle ne touche NI la base, NI la clé des originaux : elle transmet des images de pages (une à une,
 * gardées en mémoire, jamais écrites sur disque) au poste qui les demande, et renvoie le texte lu.
 * Si aucun poste n'est connecté, le worker fait l'OCR lui-même (secours).
 *
 * Côté poste (HTTPS, certificat client signé par l'autorité privée ET empreinte inscrite dans
 * clients-autorises.txt, relue à chaque requête : retrait = effet immédiat) :
 *   GET  /v1/tache            → image PNG de la page (en-têtes X-Tache, X-Dpi) ; 204 s'il n'y a rien (attente ≤ 25 s)
 *   POST /v1/resultat/<id>    → corps = sortie TSV de tesseract ; en-tête X-Erreur: 1 si échec
 * Côté worker (HTTP interne, jeton) :
 *   POST /interne/ocr?dpi=300[&mode=pdf] → corps = PNG (ou JPEG occulté en mode pdf) ; réponse = TSV (ou PDF d'une page en base64) (503 si aucun poste, 504 si délai dépassé)
 *   GET  /interne/etat
 */
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { TLSSocket } from "node:tls";

const TLS_DIR = process.env.PASSERELLE_TLS_DIR ?? "/tls";
const JETON = process.env.PASSERELLE_JETON ?? "";
const PORT_POSTE = Number(process.env.PASSERELLE_PORT ?? 8443);
const PORT_INTERNE = Number(process.env.PASSERELLE_PORT_INTERNE ?? 8090);
const ATTENTE_MAX_MS = 25_000;
const POSTE_ACTIF_MS = 45_000;
const DELAI_TACHE_MS = 150_000;
const FILE_MAX = 16;
const IMAGE_MAX = 40 * 1024 * 1024;
const RESULTAT_MAX = 8 * 1024 * 1024;

if (JETON.length < 32) {
  console.error("PASSERELLE_JETON absent ou trop court (32 caractères minimum)");
  process.exit(1);
}

type Tache = {
  id: string;
  png: Buffer;
  dpi: number;
  mode: "texte" | "pdf";
  prise: boolean;
  fin: (r: { tsv?: string; erreur?: string }) => void;
};
const attente: Tache[] = [];
const enCours = new Map<string, Tache>();
const guetteurs: { res: ServerResponse; minuteur: NodeJS.Timeout }[] = [];
let posteVuLe = 0;
let traitees = 0;

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

function lireCorps(req: IncomingMessage, max: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const morceaux: Buffer[] = [];
    let taille = 0;
    req.on("data", (c: Buffer) => {
      taille += c.length;
      if (taille > max) {
        reject(new Error("corps trop volumineux"));
        req.destroy();
        return;
      }
      morceaux.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(morceaux)));
    req.on("error", reject);
  });
}

function repondre(res: ServerResponse, code: number, corps: string | Buffer = "", type = "text/plain; charset=utf-8", extra: Record<string, string> = {}) {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra });
  res.end(corps);
}

/** Donne la tâche à un poste en attente, s'il y en a un et qu'une tâche attend. */
function distribuer() {
  while (attente.length && guetteurs.length) {
    const g = guetteurs.shift()!;
    clearTimeout(g.minuteur);
    if (g.res.destroyed || g.res.writableEnded) continue; // le poste a raccroché : tâche non perdue
    const t = attente.shift()!;
    t.prise = true;
    enCours.set(t.id, t);
    repondre(g.res, 200, t.png, t.mode === "pdf" ? "image/jpeg" : "image/png", { "X-Tache": t.id, "X-Dpi": String(t.dpi), "X-Mode": t.mode });
  }
}

/* ───────────── Poste de confiance (mTLS) ───────────── */

function empreinteAutorisee(sock: TLSSocket): string | null {
  const cert = sock.getPeerCertificate();
  if (!sock.authorized || !cert?.raw) return null;
  const empreinte = createHash("sha256").update(cert.raw).digest("hex");
  try {
    const liste = readFileSync(`${TLS_DIR}/clients-autorises.txt`, "utf8").split("\n");
    for (const l of liste) if (l.trim().split(/\s+/)[0] === empreinte) return l.trim().split(/\s+/)[1] ?? "poste";
  } catch {
    /* liste illisible : personne n'est autorisé */
  }
  return null;
}

async function gererPoste(req: IncomingMessage, res: ServerResponse) {
  const poste = empreinteAutorisee(req.socket as TLSSocket);
  if (!poste) return repondre(res, 403, "poste non autorisé");
  posteVuLe = Date.now();
  const url = new URL(req.url ?? "/", "https://x");

  if (req.method === "GET" && url.pathname === "/v1/tache") {
    const minuteur = setTimeout(() => {
      const i = guetteurs.findIndex((g) => g.res === res);
      if (i >= 0) guetteurs.splice(i, 1);
      repondre(res, 204);
    }, ATTENTE_MAX_MS);
    guetteurs.push({ res, minuteur });
    res.on("close", () => {
      clearTimeout(minuteur);
      const i = guetteurs.findIndex((g) => g.res === res);
      if (i >= 0) guetteurs.splice(i, 1);
    });
    distribuer();
    return;
  }

  const m = url.pathname.match(/^\/v1\/resultat\/([0-9a-f-]{36})$/);
  if (req.method === "POST" && m) {
    const t = enCours.get(m[1]);
    if (!t) return repondre(res, 404, "tâche inconnue ou expirée");
    let corps: Buffer;
    try {
      corps = await lireCorps(req, RESULTAT_MAX);
    } catch {
      return repondre(res, 413, "résultat trop volumineux");
    }
    enCours.delete(t.id);
    if (req.headers["x-erreur"] === "1") t.fin({ erreur: corps.toString("utf8").slice(0, 300) });
    else t.fin({ tsv: corps.toString("utf8") });
    return repondre(res, 204);
  }
  repondre(res, 404, "inconnu");
}

/* ───────────── Worker (réseau interne) ───────────── */

function jetonValide(req: IncomingMessage): boolean {
  const donne = Buffer.from(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
  const attendu = Buffer.from(JETON);
  return donne.length === attendu.length && timingSafeEqual(donne, attendu);
}

async function gererInterne(req: IncomingMessage, res: ServerResponse) {
  if (!jetonValide(req)) return repondre(res, 401, "jeton invalide");
  const url = new URL(req.url ?? "/", "http://x");
  const actif = Date.now() - posteVuLe < POSTE_ACTIF_MS;

  if (req.method === "GET" && url.pathname === "/interne/etat") {
    return repondre(res, 200, JSON.stringify({ poste: actif, attente: attente.length, enCours: enCours.size, traitees }), "application/json");
  }
  if (req.method === "POST" && url.pathname === "/interne/ocr") {
    if (!actif) return repondre(res, 503, "aucun poste connecté");
    if (attente.length + enCours.size >= FILE_MAX) return repondre(res, 503, "file pleine");
    let png: Buffer;
    try {
      png = await lireCorps(req, IMAGE_MAX);
    } catch {
      return repondre(res, 413, "image trop volumineuse");
    }
    const dpi = Math.min(600, Math.max(72, Number(url.searchParams.get("dpi")) || 300));
    // mode=pdf : page déjà occultée (JPEG) → PDF d'une page avec couche de texte, renvoyé en base64. Défaut : analyse (TSV).
    const mode = url.searchParams.get("mode") === "pdf" ? "pdf" : "texte";
    const id = randomUUID();
    const t0 = Date.now();
    const resultat = await new Promise<{ tsv?: string; erreur?: string }>((resolve) => {
      const tache: Tache = { id, png, dpi, mode, prise: false, fin: (r) => { clearTimeout(delai); resolve(r); } };
      const delai = setTimeout(() => {
        const i = attente.indexOf(tache);
        if (i >= 0) attente.splice(i, 1);
        enCours.delete(id);
        resolve({ erreur: "délai dépassé" });
      }, DELAI_TACHE_MS);
      // Le worker a raccroché : on retire la tâche, le poste n'a plus à la traiter.
      res.on("close", () => {
        if (!res.writableEnded) {
          const i = attente.indexOf(tache);
          if (i >= 0) attente.splice(i, 1);
          enCours.delete(id);
          clearTimeout(delai);
        }
      });
      attente.push(tache);
      distribuer();
    });
    if (resultat.tsv === undefined) return repondre(res, resultat.erreur === "délai dépassé" ? 504 : 502, resultat.erreur ?? "échec");
    traitees++;
    log(`page traitée en ${Date.now() - t0} ms (${dpi} dpi)`);
    return repondre(res, 200, resultat.tsv, "text/tab-separated-values; charset=utf-8");
  }
  repondre(res, 404, "inconnu");
}

/** Poste disparu (éteint, réseau coupé) : on libère aussitôt les tâches en attente ou en cours, le worker se rabat sur son OCR local. */
setInterval(() => {
  if (Date.now() - posteVuLe < 60_000) return;
  for (const t of [...attente.splice(0), ...enCours.values()]) {
    enCours.delete(t.id);
    t.fin({ erreur: "poste perdu" });
  }
}, 5_000).unref();

/* ───────────── Démarrage ───────────── */

const securise = (f: (q: IncomingMessage, r: ServerResponse) => Promise<void>) => (q: IncomingMessage, r: ServerResponse) =>
  f(q, r).catch((e) => {
    console.error("erreur :", e instanceof Error ? e.message : e);
    repondre(r, 500, "erreur interne");
  });

const serveurPoste = https.createServer(
  {
    key: readFileSync(`${TLS_DIR}/serveur.key`),
    cert: readFileSync(`${TLS_DIR}/serveur.crt`),
    ca: readFileSync(`${TLS_DIR}/ca.crt`),
    requestCert: true,
    rejectUnauthorized: true, // pas de certificat client valide = pas de connexion
    minVersion: "TLSv1.3",
  },
  securise(gererPoste),
);
serveurPoste.requestTimeout = 120_000;
serveurPoste.headersTimeout = 20_000;
serveurPoste.on("tlsClientError", () => {}); // sondes et clients sans certificat : silence
serveurPoste.listen(PORT_POSTE, "0.0.0.0", () => log(`passerelle (poste, mTLS) sur :${PORT_POSTE}`));

const serveurInterne = http.createServer(securise(gererInterne));
serveurInterne.requestTimeout = 180_000;
serveurInterne.listen(PORT_INTERNE, "0.0.0.0", () => log(`passerelle (interne) sur :${PORT_INTERNE}`));

for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => process.exit(0));
