import { site } from "@/lib/config";
import { cheminMesurable, enregistrerVue, ignorer } from "@/lib/mesure";

export const dynamic = "force-dynamic";

/** Reçoit une consultation de page (voir src/lib/mesure.ts). Répond toujours 204, sans rien renvoyer. */
export async function POST(req: Request) {
  const fin = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  try {
    const hote = new URL(site.url).host;
    const origine = req.headers.get("origin");
    if (origine && new URL(origine).host !== hote) return fin;
    if (ignorer(req)) return fin;
    const corps = JSON.parse((await req.text()).slice(0, 1000)) as { p?: unknown; r?: unknown };
    const chemin = cheminMesurable(corps.p);
    if (!chemin) return fin;
    await enregistrerVue(req, chemin, corps.r, hote);
  } catch {
    /* la mesure ne doit jamais gêner le site */
  }
  return fin;
}
