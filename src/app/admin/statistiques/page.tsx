import { verifierAdminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { formatDateCourte, formatEntier } from "@/lib/format";

export const dynamic = "force-dynamic";

const NOMS: Record<string, string> = {
  "/": "Accueil",
  "/communes": "Liste des communes",
  "/departements": "Départements",
  "/methodologie": "Méthodologie",
  "/a-propos": "À propos",
  "/presse": "Presse",
  "/mentions-legales": "Mentions légales",
  "/recherche": "Recherche",
  "/autre": "Autres pages",
};

const jourIso = (d: Date) => d.toISOString().slice(0, 10);

export default async function Audience() {
  await verifierAdminPage();
  const debut = new Date(Date.now() - 29 * 86_400_000);
  const [jours, pages, sources] = await Promise.all([
    db.statJour.findMany({ where: { jour: { gte: debut } }, orderBy: { jour: "asc" } }),
    db.statPage.groupBy({ by: ["chemin"], where: { jour: { gte: debut } }, _sum: { vues: true, visiteurs: true }, orderBy: { _sum: { vues: "desc" } }, take: 25 }),
    db.statSource.groupBy({ by: ["source"], where: { jour: { gte: debut } }, _sum: { visites: true }, orderBy: { _sum: { visites: "desc" } }, take: 15 }),
  ]);
  const parJour = new Map(jours.map((j) => [jourIso(j.jour), j]));
  const serie = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(debut.getTime() + i * 86_400_000);
    const j = parJour.get(jourIso(d));
    return { d, vues: j?.vues ?? 0, visiteurs: j?.visiteurs ?? 0 };
  });
  const max = Math.max(1, ...serie.map((s) => s.visiteurs));
  const somme = (liste: typeof serie, cle: "vues" | "visiteurs") => liste.reduce((t, s) => t + s[cle], 0);
  const aujourdhui = serie[serie.length - 1];
  const sept = serie.slice(-7);

  return (
    <>
      <h1>Audience</h1>
      <p className="discret">
        Mesure anonyme, sans cookie : seuls des compteurs par jour sont conservés (13 mois). « Visiteurs » = visiteurs distincts dans la journée ; une personne qui revient
        un autre jour est recomptée, et les visiteurs avec « Ne pas me suivre » ne sont pas comptés.
      </p>

      <div className="admin-grille">
        {[
          { t: "Aujourd'hui", v: aujourdhui.visiteurs, p: aujourdhui.vues },
          { t: "7 derniers jours", v: somme(sept, "visiteurs"), p: somme(sept, "vues") },
          { t: "30 derniers jours", v: somme(serie, "visiteurs"), p: somme(serie, "vues") },
        ].map((c) => (
          <div key={c.t} className="carte">
            <h2 className="titre-carte">{c.t}</h2>
            <p style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>{formatEntier(c.v)}</p>
            <p className="discret petit">visiteurs · {formatEntier(c.p)} pages vues</p>
          </div>
        ))}
      </div>

      <div className="carte">
        <h2 className="titre-carte">Visiteurs par jour (30 jours)</h2>
        <div role="img" aria-label="Visiteurs par jour" style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 140 }}>
          {serie.map((s) => (
            <div key={s.d.toISOString()} title={`${formatDateCourte(s.d)} : ${s.visiteurs} visiteurs, ${s.vues} pages vues`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }}>
              <div style={{ height: `${(s.visiteurs / max) * 100}%`, minHeight: s.visiteurs ? 2 : 0, background: "var(--bleu, #1b3d8f)", borderRadius: "3px 3px 0 0" }} />
            </div>
          ))}
        </div>
        <p className="discret petit">Du {formatDateCourte(serie[0].d)} au {formatDateCourte(serie[serie.length - 1].d)} · maximum {formatEntier(max)} visiteurs par jour</p>
      </div>

      <div className="admin-grille">
        <div className="carte tableau-defilant">
          <h2 className="titre-carte">Pages les plus vues</h2>
          <table>
            <thead><tr><th>Page</th><th className="nombre">Vues</th><th className="nombre">Visiteurs*</th></tr></thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.chemin}>
                  <td>{NOMS[p.chemin] ?? p.chemin}</td>
                  <td className="nombre">{formatEntier(p._sum.vues ?? 0)}</td>
                  <td className="nombre">{formatEntier(p._sum.visiteurs ?? 0)}</td>
                </tr>
              ))}
              {pages.length === 0 && <tr><td colSpan={3} className="discret">Pas encore de données.</td></tr>}
            </tbody>
          </table>
          <p className="discret petit">* somme des visiteurs distincts par jour et par page.</p>
        </div>
        <div className="carte tableau-defilant">
          <h2 className="titre-carte">D&apos;où viennent les visiteurs</h2>
          <table>
            <thead><tr><th>Source</th><th className="nombre">Visites</th></tr></thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.source}>
                  <td>{s.source === "direct" ? "Accès direct (ou sans référent)" : s.source}</td>
                  <td className="nombre">{formatEntier(s._sum.visites ?? 0)}</td>
                </tr>
              ))}
              {sources.length === 0 && <tr><td colSpan={2} className="discret">Pas encore de données.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
