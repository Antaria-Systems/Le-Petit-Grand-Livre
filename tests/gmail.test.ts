/** Connexion Gmail : chiffrement du jeton et lecture d'un message MIME (fonctions pures, sans base ni réseau). */
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.GMAIL_TOKEN_KEY = "cle-de-test";
const { chiffrerJeton, dechiffrerJeton, lireMessage } = await import("../src/lib/gmail");

test("jeton : aller-retour chiffré, illisible sans la clé, non déterministe", () => {
  const c = chiffrerJeton("1//refresh-secret");
  assert.ok(!c.includes("refresh"));
  assert.equal(dechiffrerJeton(c), "1//refresh-secret");
  assert.notEqual(chiffrerJeton("1//refresh-secret"), c);
  process.env.GMAIL_TOKEN_KEY = "autre";
  assert.throws(() => dechiffrerJeton(c));
  process.env.GMAIL_TOKEN_KEY = "cle-de-test";
});

const b64 = (s: string) => Buffer.from(s).toString("base64url");
test("message : texte, pièces jointes et en-têtes", () => {
  const c = lireMessage({
    id: "m1", threadId: "t1", internalDate: "1797590000000", labelIds: ["INBOX"],
    payload: {
      mimeType: "multipart/mixed",
      headers: [{ name: "From", value: "Mairie <mairie@exemple.fr>" }, { name: "To", value: "le-petit-grand-livre@antaria-systems.fr" }, { name: "Subject", value: "Re: Demande — Laprade, exercice 2025" }],
      parts: [
        { mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("Bonjour,\nVoici les pièces.") } }, { mimeType: "text/html", body: { data: b64("<p>Bonjour</p>") } }] },
        { mimeType: "application/pdf", filename: "budget.pdf", body: { attachmentId: "att1", size: 1234 } },
      ],
    },
  });
  assert.equal(c.sujet, "Re: Demande — Laprade, exercice 2025");
  assert.equal(c.corps, "Bonjour,\nVoici les pièces.");
  assert.deepEqual(c.pieces, [{ id: "att1", nom: "budget.pdf", type: "application/pdf", taille: 1234 }]);
  assert.equal(c.threadId, "t1");
});

test("message HTML seul : converti en texte", () => {
  const c = lireMessage({ id: "m2", threadId: "t2", internalDate: "1", payload: { mimeType: "text/html", headers: [], body: { data: b64("<div>Ligne 1<br>Ligne&nbsp;2 &amp; fin</div><style>x{}</style>") } } });
  assert.equal(c.corps, "Ligne 1\nLigne 2 & fin");
});
