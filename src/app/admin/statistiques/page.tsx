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

  const maxPage = Math.max(1, ...pages.map((p) => p._sum.vues ?? 0));
  const maxSource = Math.max(1, ...sources.map((s) => s._sum.visites ?? 0));
  const tuiles = [
    { t: "Aujourd'hui", v: aujourdhui.visiteurs, p: aujourdhui.vues },
    { t: "7 derniers jours", v: somme(sept, "visiteurs"), p: somme(sept, "vues") },
    { t: "30 derniers jours", v: somme(serie, "visiteurs"), p: somme(serie, "vues") },
  ];
  const jourCourt = (d: Date) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);

  return (
    <section className="section">
      <div className="conteneur audience">
      <header className="audience-tete">
        <h1>Audience</h1>
        <p className="discret">
          Mesure anonyme, sans cookie : seuls des compteurs par jour sont conservés (13 mois). Un visiteur est compté une fois par jour ; celui qui revient le
          lendemain est recompté, et les navigateurs avec « Ne pas me suivre » ne sont pas mesurés.
        </p>
      </header>

      <div className="audience-tuiles">
        {tuiles.map((c) => (
          <div key={c.t} className="audience-tuile">
            <span className="audience-tuile-titre">{c.t}</span>
            <strong className="audience-tuile-valeur">{formatEntier(c.v)}</strong>
            <span className="audience-tuile-detail">visiteurs · {formatEntier(c.p)} pages vues</span>
          </div>
        ))}
      </div>

      <section className="audience-bloc">
        <h2>Visiteurs par jour</h2>
        <div className="audience-graphe" role="img" aria-label="Visiteurs par jour sur 30 jours">
          {serie.map((s) => (
            <div key={s.d.toISOString()} className="audience-barre" tabIndex={0}>
              <span className="audience-info">
                {jourCourt(s.d)} · {s.visiteurs} visiteur{s.visiteurs > 1 ? "s" : ""} · {s.vues} vue{s.vues > 1 ? "s" : ""}
              </span>
              <span className={`audience-barre-rempl${s.visiteurs ? "" : " audience-zero"}`} style={{ height: s.visiteurs ? `${(s.visiteurs / max) * 100}%` : undefined }} />
            </div>
          ))}
        </div>
        <div className="audience-axe">
          <span>{jourCourt(serie[0].d)}</span>
          <span>maximum : {formatEntier(max)} visiteur{max > 1 ? "s" : ""} par jour</span>
          <span>{jourCourt(serie[serie.length - 1].d)}</span>
        </div>
      </section>

      <div className="audience-colonnes">
        <section className="audience-bloc">
          <h2>Pages les plus vues</h2>
          {pages.length === 0 ? (
            <p className="discret">Pas encore de données.</p>
          ) : (
            <ol className="audience-liste">
              {pages.map((p) => (
                <li key={p.chemin} style={{ "--part": `${((p._sum.vues ?? 0) / maxPage) * 100}%` } as React.CSSProperties}>
                  <span className="audience-nom">{NOMS[p.chemin] ?? p.chemin}</span>
                  <span className="audience-nb">{formatEntier(p._sum.vues ?? 0)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="discret petit">Pages vues sur 30 jours.</p>
        </section>

        <section className="audience-bloc">
          <h2>D&apos;où viennent les visiteurs</h2>
          {sources.length === 0 ? (
            <p className="discret">Pas encore de données.</p>
          ) : (
            <ol className="audience-liste">
              {sources.map((s) => (
                <li key={s.source} style={{ "--part": `${((s._sum.visites ?? 0) / maxSource) * 100}%` } as React.CSSProperties}>
                  <span className="audience-nom">{s.source === "direct" ? "Accès direct ou sans référent" : s.source}</span>
                  <span className="audience-nb">{formatEntier(s._sum.visites ?? 0)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="discret petit">Visites sur 30 jours.</p>
        </section>
      </div>
      </div>
    </section>
  );
}
