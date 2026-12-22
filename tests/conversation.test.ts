import assert from "node:assert/strict";
import { test } from "node:test";
import { nomExpediteur, separerCitation, sujetPropre } from "../src/lib/conversation";

test("objet : préfixes de réponse retirés", () => {
  assert.equal(sujetPropre("Re: RE : Fwd: Demande — Laprade, exercice 2025"), "Demande — Laprade, exercice 2025");
  assert.equal(sujetPropre("Re:"), "(sans objet)");
  assert.equal(sujetPropre("Réponse à votre demande"), "Réponse à votre demande");
});

test("expéditeur : nom lisible", () => {
  assert.equal(nomExpediteur('"Mairie de LAPRADE" <mairie@laprade11.fr>'), "Mairie de LAPRADE");
  assert.equal(nomExpediteur("<x@y.fr>"), "x@y.fr");
  assert.equal(nomExpediteur("simple@y.fr"), "simple@y.fr");
});

test("citation : séparée du texte nouveau", () => {
  const a = separerCitation("Merci beaucoup.\n\nCordialement\n\nLe jeu. 17 déc. 2026 à 15:21, Mairie <m@x.fr>\na écrit :\n> Bonjour\n> Voici");
  assert.equal(a.nouveau, "Merci beaucoup.\n\nCordialement");
  assert.ok(a.cite.startsWith("Le jeu. 17 déc."));
  const b = separerCitation("Ok.\n> ligne 1\n> ligne 2\nFin");
  assert.equal(b.nouveau, "Ok.");
  const c = separerCitation("Bonjour,\nRien de cité ici.");
  assert.equal(c.cite, "");
  const d = separerCitation("Le 3 mai à 10:00, X a écrit :\n> tout est cité");
  assert.equal(d.cite, "");
  const e = separerCitation("Réponse.\n\n-----Message d'origine-----\nDe : a\nEnvoyé : b");
  assert.equal(e.nouveau, "Réponse.");
  const f = separerCitation("Salut\n\nDe : Quelqu'un <q@x.fr>\nEnvoyé : lundi\nÀ : nous");
  assert.equal(f.nouveau, "Salut");
});
