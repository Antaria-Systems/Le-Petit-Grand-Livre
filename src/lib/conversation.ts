/** Mise en forme des courriels en conversation (fonctions pures, testées). */

/** « Re: Fwd: Objet » → « Objet » */
export function sujetPropre(sujet: string): string {
  let s = sujet.trim();
  for (;;) {
    const n = s.replace(/^(?:re|tr|fw|fwd|réf|ref)\s*:\s*/i, "");
    if (n === s) break;
    s = n;
  }
  return s || "(sans objet)";
}

/** Nom lisible d'une adresse « Prénom Nom <a@b.fr> ». */
export function nomExpediteur(de: string): string {
  const m = de.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  const nom = m?.[1]?.trim();
  return nom ? nom : (m?.[2] ?? de).trim();
}

const CITATIONS = [
  // « Le jeudi 17 déc. 2026 à 15:21, Nom <x@y.fr> a écrit : » (éventuellement sur deux lignes)
  /\n[ \t]*(?:Le|On)\s[^\n]{0,200}(?:\n[^\n]{0,160})?\s(?:a écrit|wrote)\s*:/i,
  /\n[ \t]*-{2,}\s*(?:Message d'origine|Original Message|Message transféré|Forwarded message)\s*-{2,}/i,
  /\n[ \t]*\*?(?:De|From)\s*:\*?\s[^\n]*\n[ \t]*\*?(?:Envoyé|Date|Sent)\s*:/i,
  /\n[ \t]*\*?envoyé\s*:\*?\s[^\n]*\n[ \t]*\*?de\s*:\*?/i,
  /\n(?:[ \t]*>[^\n]*\n?){2,}/,
];

/** Sépare le texte nouveau de la citation du message précédent. */
export function separerCitation(corps: string): { nouveau: string; cite: string } {
  const t = "\n" + corps.replace(/\r\n/g, "\n");
  let coupe = -1;
  for (const re of CITATIONS) {
    const m = re.exec(t);
    if (m && (coupe === -1 || m.index < coupe)) coupe = m.index;
  }
  if (coupe === -1) return { nouveau: corps.trim(), cite: "" };
  const nouveau = t.slice(0, coupe).trim();
  // Une citation qui efface tout le message (transfert, réponse vide) : on garde tout.
  if (!nouveau) return { nouveau: corps.trim(), cite: "" };
  return { nouveau, cite: t.slice(coupe).trim() };
}
