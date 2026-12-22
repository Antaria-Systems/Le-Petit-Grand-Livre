/**
 * Accès en ligne de commande aux courriels (lecture seule) :
 *   docker compose --profile tools run --rm tools node --import tsx scripts/courriels.ts <commande>
 *
 *   sync-complet                 passe complète sur toute la boîte filtrée
 *   sync                         synchronise les courriels de la plateforme
 *   liste [n] [a-traiter|plateforme]        derniers courriels copiés en base
 *   lire <id|gmailId>            texte d'un courriel copié
 *   recherche "<requête Gmail>"  recherche directe dans toute la boîte (rien n'est stocké)
 *   direct <gmailId>             lit un message de la boîte, copié ou non
 *   pj <id|gmailId> <dossier>    télécharge les pièces jointes
 */
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { reconcilierTout, synchroniserCourriels } from "../src/lib/courriels";
import { db } from "../src/lib/db";
import { lireCourrielGmail, pieceJointe, rechercherDirect, type Piece } from "../src/lib/gmail";

const [cmd, a, b] = process.argv.slice(2);
const ligne = (d: Date, de: string, sujet: string, id: string) => `${d.toISOString().slice(0, 16).replace("T", " ")}  ${id}  ${de.replace(/<.*>/, "").trim().slice(0, 28).padEnd(28)}  ${sujet.slice(0, 90)}`;
const trouver = (x: string) => db.courriel.findFirst({ where: { OR: [{ id: x }, { gmailId: x }] } });

async function main() {
  if (cmd === "sync") console.log(await synchroniserCourriels());
  else if (cmd === "sync-complet") console.log({ copies: await reconcilierTout() });
  else if (cmd === "liste") {
    const l = await db.courriel.findMany({ where: b === "a-traiter" ? { traite: false, sortant: false, plateforme: true } : b === "plateforme" ? { plateforme: true } : {}, orderBy: { date: "desc" }, take: Number(a) || 30, include: { commune: { select: { nom: true } } } });
    for (const c of l) console.log(ligne(c.date, c.sortant ? `→ ${c.a}` : c.de, `${c.commune ? `[${c.commune.nom}] ` : ""}${c.sujet}`, c.gmailId));
  } else if (cmd === "lire" && a) {
    const c = await trouver(a);
    if (!c) throw new Error("Courriel introuvable");
    console.log(`De : ${c.de}\nÀ : ${c.a}\nDate : ${c.date.toISOString()}\nObjet : ${c.sujet}\nPièces : ${(c.pieces as Piece[]).map((p) => p.nom).join(" | ") || "aucune"}\n\n${c.corps}`);
  } else if (cmd === "recherche" && a) {
    for (const c of await rechercherDirect(a, Number(b) || 20)) console.log(ligne(c.date, c.de, c.sujet, c.gmailId));
  } else if (cmd === "direct" && a) {
    const c = await lireCourrielGmail(a);
    console.log(`De : ${c.de}\nÀ : ${c.a}\nDate : ${c.date.toISOString()}\nObjet : ${c.sujet}\nPièces : ${c.pieces.map((p) => p.nom).join(" | ") || "aucune"}\n\n${c.corps}`);
  } else if (cmd === "pj" && a && b) {
    const base = await trouver(a);
    const gmailId = base?.gmailId ?? a;
    const pieces = base ? (base.pieces as Piece[]) : (await lireCourrielGmail(a)).pieces;
    await mkdir(b, { recursive: true });
    for (const p of pieces) {
      const f = path.join(b, p.nom.replace(/[\\/]/g, "_"));
      await writeFile(f, await pieceJointe(gmailId, p.id));
      console.log(f);
    }
  } else console.log("Commandes : sync | liste [n] [a-traiter|plateforme] | lire <id> | recherche \"<requête>\" [n] | direct <gmailId> | pj <id> <dossier>");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => db.$disconnect());
