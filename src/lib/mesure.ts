/**
 * Mesure d'audience anonyme, sans cookie ni consentement (exemption CNIL « mesure d'audience »).
 *
 * Principes :
 *  - aucun identifiant ni adresse IP n'est stocké : la base ne contient que des compteurs par jour ;
 *  - pour ne compter qu'une fois un visiteur dans la journée, on garde EN MÉMOIRE SEULEMENT une empreinte
 *    (IP + navigateur + sel aléatoire du jour). Le sel n'est jamais écrit ; il change chaque jour et à
 *    chaque redémarrage, donc l'empreinte ne peut ni être retrouvée ni suivie d'un jour à l'autre ;
 *  - signal « Do Not Track » / « Global Privacy Control » respecté ;
 *  - pas de suivi inter-sites, pas de croisement avec d'autres données, conservation de 13 mois au plus.
 */
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

const BOTS = /bot|crawl|spider|slurp|bing|facebookexternalhit|preview|monitor|uptime|curl|wget|python|java\/|headless|lighthouse|pingdom|discord|telegram|whatsapp|slack/i;
const SEGMENTS = new Set(["communes", "departements", "methodologie", "a-propos", "presse", "mentions-legales", "recherche"]);
const MAX_EMPREINTES = 200_000;
const CONSERVATION_MOIS = 13;

const jourParis = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d); // AAAA-MM-JJ

let jourCourant = "";
let sel = "";
let visiteurs = new Set<string>();
let visiteursPage = new Set<string>();

function etatDuJour(): string {
  const j = jourParis();
  if (j !== jourCourant) {
    jourCourant = j;
    sel = randomBytes(16).toString("hex");
    visiteurs = new Set();
    visiteursPage = new Set();
  }
  return j;
}

/** Chemin « public » normalisé, ou null s'il ne doit pas être compté. */
export function cheminMesurable(brut: unknown): string | null {
  if (typeof brut !== "string" || !brut.startsWith("/") || brut.length > 200) return null;
  const chemin = brut.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (chemin === "/") return "/";
  const [, premier, second, ...reste] = chemin.split("/");
  if (!SEGMENTS.has(premier)) return /^\/(admin|api|verification|connexion|documents|indexnow|cartes)(\/|$)/.test(chemin) ? null : "/autre";
  if (reste.length || (second && !/^[a-z0-9-]{1,80}$/.test(second))) return `/${premier}`;
  return second ? `/${premier}/${second}` : `/${premier}`;
}

export function sourceExterne(referent: unknown, hoteSite: string): string {
  if (typeof referent !== "string" || !referent) return "direct";
  try {
    const h = new URL(referent).hostname.replace(/^www\./, "").toLowerCase().slice(0, 60);
    if (!h || h === hoteSite.replace(/^www\./, "")) return "";
    return h;
  } catch {
    return "direct";
  }
}

export function ignorer(req: Request): boolean {
  const h = req.headers;
  if (h.get("dnt") === "1" || h.get("sec-gpc") === "1") return true;
  const ua = h.get("user-agent") ?? "";
  return !ua || BOTS.test(ua);
}

/**
 * Adresse du visiteur derrière Cloudflare puis Nginx Proxy Manager. Cloudflare met l'IP réelle dans
 * CF-Connecting-IP ; à défaut, X-Real-IP (NPM) puis le premier élément de X-Forwarded-For.
 * Elle ne sert qu'à calculer l'empreinte en mémoire, jamais stockée.
 */
export function adresseVisiteur(h: Headers): string {
  const candidats = [h.get("cf-connecting-ip"), h.get("x-real-ip"), (h.get("x-forwarded-for") ?? "").split(",")[0]];
  for (const c of candidats) {
    const v = (c ?? "").trim();
    if (v && v.length <= 45 && /^[0-9a-fA-F:.]+$/.test(v)) return v;
  }
  return "?";
}

export async function enregistrerVue(req: Request, chemin: string, referent: unknown, hoteSite: string) {
  const jour = etatDuJour();
  const ip = adresseVisiteur(req.headers);
  const empreinte = createHash("sha256").update(`${sel}|${ip}|${req.headers.get("user-agent") ?? ""}`).digest("base64url").slice(0, 22);
  const nouveau = !visiteurs.has(empreinte) && visiteurs.size < MAX_EMPREINTES;
  const clePage = `${empreinte}|${chemin}`;
  const nouveauPage = !visiteursPage.has(clePage) && visiteursPage.size < MAX_EMPREINTES * 3;
  if (nouveau) visiteurs.add(empreinte);
  if (nouveauPage) visiteursPage.add(clePage);

  const v = nouveau ? 1 : 0;
  const vp = nouveauPage ? 1 : 0;
  await db.$executeRaw`INSERT INTO "StatJour" ("jour","vues","visiteurs") VALUES (${jour}::date, 1, ${v}) ON CONFLICT ("jour") DO UPDATE SET "vues" = "StatJour"."vues" + 1, "visiteurs" = "StatJour"."visiteurs" + ${v}`;
  await db.$executeRaw`INSERT INTO "StatPage" ("jour","chemin","vues","visiteurs") VALUES (${jour}::date, ${chemin}, 1, ${vp}) ON CONFLICT ("jour","chemin") DO UPDATE SET "vues" = "StatPage"."vues" + 1, "visiteurs" = "StatPage"."visiteurs" + ${vp}`;
  if (nouveau) {
    const source = sourceExterne(referent, hoteSite);
    if (source) {
      await db.$executeRaw`INSERT INTO "StatSource" ("jour","source","visites") VALUES (${jour}::date, ${source}, 1) ON CONFLICT ("jour","source") DO UPDATE SET "visites" = "StatSource"."visites" + 1`;
    }
  }
}

/** Supprime les compteurs de plus de 13 mois. */
export async function purgerStatistiques(): Promise<void> {
  const limite = new Date();
  limite.setUTCMonth(limite.getUTCMonth() - CONSERVATION_MOIS);
  await db.statJour.deleteMany({ where: { jour: { lt: limite } } });
  await db.statPage.deleteMany({ where: { jour: { lt: limite } } });
  await db.statSource.deleteMany({ where: { jour: { lt: limite } } });
}
