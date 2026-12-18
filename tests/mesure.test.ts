/** Mesure d'audience : normalisation des chemins et du référent (aucune base nécessaire pour ces fonctions pures). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { adresseVisiteur, cheminMesurable, ignorer, sourceExterne } from "../src/lib/mesure";

test("chemins : normalisés, sans paramètres, zones privées exclues", () => {
  assert.equal(cheminMesurable("/"), "/");
  assert.equal(cheminMesurable("/communes/laprade-11189/?onglet=a#b"), "/communes/laprade-11189");
  assert.equal(cheminMesurable("/communes/laprade-11189/documents/x"), "/communes");
  assert.equal(cheminMesurable("/admin/communes/11066"), null);
  assert.equal(cheminMesurable("/verification/11189"), null);
  assert.equal(cheminMesurable("/api/mesure"), null);
  assert.equal(cheminMesurable("/n-importe-quoi-123"), "/autre");
  assert.equal(cheminMesurable("/communes/" + "a".repeat(90)), "/communes");
  assert.equal(cheminMesurable("http://x"), null);
  assert.equal(cheminMesurable(42), null);
});

test("référent : domaine seul, interne ignoré", () => {
  assert.equal(sourceExterne("https://www.google.com/search?q=secret", "lpgl.antaria-systems.fr"), "google.com");
  assert.equal(sourceExterne("https://lpgl.antaria-systems.fr/communes/x", "lpgl.antaria-systems.fr"), "");
  assert.equal(sourceExterne("", "lpgl.antaria-systems.fr"), "direct");
});

test("DNT, GPC et robots ne sont pas comptés", () => {
  const r = (h: Record<string, string>) => new Request("http://x/api/mesure", { method: "POST", headers: h });
  assert.equal(ignorer(r({ "user-agent": "Mozilla/5.0 Firefox", dnt: "1" })), true);
  assert.equal(ignorer(r({ "user-agent": "Mozilla/5.0 Firefox", "sec-gpc": "1" })), true);
  assert.equal(ignorer(r({ "user-agent": "Googlebot/2.1" })), true);
  assert.equal(ignorer(r({ "user-agent": "Mozilla/5.0 Firefox" })), false);
});

test("adresse du visiteur : Cloudflare d'abord, puis X-Real-IP, puis X-Forwarded-For", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  assert.equal(adresseVisiteur(h({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "10.0.0.1" })), "203.0.113.7");
  assert.equal(adresseVisiteur(h({ "x-real-ip": "198.51.100.2", "x-forwarded-for": "10.0.0.1" })), "198.51.100.2");
  assert.equal(adresseVisiteur(h({ "x-forwarded-for": "2001:db8::1, 10.0.0.1" })), "2001:db8::1");
  assert.equal(adresseVisiteur(h({ "cf-connecting-ip": "<script>" })), "?");
  assert.equal(adresseVisiteur(h({})), "?");
});
