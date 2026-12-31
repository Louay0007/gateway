/**
 * Gate tests — the checks that must never regress.
 *
 * These run with `node --test marketing/` and need no network, no model and no
 * browser: the gate is pure, which is exactly why it can be the thing you trust
 * most in this pipeline.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { gate, judgeVerdict } from "../lib/gate.ts";
import { nextAngles } from "../lib/angles.ts";
import { similarity, maxSimilarity, type HistoryEntry } from "../lib/history.ts";
import { parseDraft, type Draft } from "../lib/draft.ts";
import { composeEmail } from "../lib/listmonk.ts";
import { FORBIDDEN, ALLOWED_NUMBERS } from "../facts.ts";

function draft(over: Partial<Draft> = {}): Draft {
  return {
    angle: "one-key",
    hook: "Une clé, tous les modèles",
    what: "Zaino AI, c'est une passerelle : une clé pour plusieurs modèles, en dinars.",
    how: ["Une clé remplace trois comptes", "Formats OpenAI et Anthropic compatibles", "Une seule facture par mois"],
    cta: "30 messages par jour gratuits.",
    hashtags: ["Tunisie", "Dev", "IA"],
    ...over,
  };
}

function entry(over: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: "2026-12-01-one-key",
    at: "2026-12-01T09:00:00Z",
    angle: "one-key",
    hook: "Une clé, tous les modèles",
    headline: "Zaino AI, une passerelle : une clé, plusieurs modèles, en dinars.",
    bullets: ["Une clé remplace trois comptes", "Formats compatibles", "Une seule facture"],
    email: { subject: "", text: "" },
    hashtags: [],
    scheduledFor: null,
    status: "published",
    releaseIds: [],
    fingerprint: "",
    ...over,
  };
}

test("a clean draft passes the gate", () => {
  const d = draft();
  const g = gate(d, composeEmail(d).text, []);
  assert.equal(g.ok, true, g.reason);
});

test("an eight-word hook passes, nine fails", () => {
  const eight = draft({ hook: "une deux trois quatre cinq six sept huit" });
  const nine = draft({ hook: "une deux trois quatre cinq six sept huit neuf" });
  assert.equal(gate(eight, "texte", []).ok, true);
  assert.equal(gate(nine, "texte", []).ok, false);
});

test("how must be exactly three bullets", () => {
  assert.equal(gate(draft({ how: ["a", "b"] }), "t", []).ok, false);
  assert.equal(gate(draft({ how: ["a", "b", "c", "d"] }), "t", []).ok, false);
});

test("an over-long bullet is rejected", () => {
  const long = "un deux trois quatre cinq six sept huit neuf dix onze douze treize";
  assert.equal(gate(draft({ how: [long, "b", "c"] }), "t", []).ok, false);
});

test("the same angle as the previous post is rejected", () => {
  const d = draft({ angle: "privacy" });
  const g = gate(d, "texte", [entry({ angle: "privacy" })]);
  assert.equal(g.ok, false);
  assert.match(g.reason ?? "", /angle/);
});

test("a near-identical hook is rejected by the lexical check", () => {
  const prev = entry({ angle: "one-key", hook: "Une clé pour tous les modèles" });
  const near = draft({ angle: "how-it-works", hook: "Une clé pour tous vos modèles" });
  const g = gate(near, "texte", [prev]);
  assert.equal(g.ok, false);
  assert.match(g.reason ?? "", /too close/);
});

test("a different idea passes the lexical check", () => {
  const prev = entry({ angle: "one-key", hook: "Une clé pour tous les modèles" });
  const other = draft({ angle: "privacy", hook: "Ce que le journal ne garde pas" });
  assert.equal(gate(other, "texte", [prev]).ok, true);
});

test("a number outside the facts is rejected, and named", () => {
  const g = gate(draft(), "Jusqu'à 59 dinars par mois", []);
  assert.equal(g.ok, false);
  assert.match(g.reason ?? "", /"59"/);
});

test("every published fact number is allowed", () => {
  const text = "Pro 40 DT, 1000 prompts, 5 clés. Max 70 DT, 2000 prompts, 10 clés. 30 gratuits, 3 jours.";
  const g = gate(draft(), text, []);
  assert.equal(g.ok, true, g.reason);
});

test("a vendor model name is rejected", () => {
  for (const word of ["Sonnet", "Opus", "GPT-5", "Claude", "Gemini"]) {
    const g = gate(draft(), `Propulsé par ${word}`, []);
    assert.equal(g.ok, false, `${word} should be rejected`);
  }
});

test("a partnership claim is rejected", () => {
  const g = gate(draft(), "Un partenariat officiel avec Anthropic", []);
  assert.equal(g.ok, false);
});

test("a bare Anthropic mention is rejected, but a compatibility statement is not", () => {
  assert.equal(gate(draft(), "Nous sommes Anthropic", []).ok, false);
  assert.equal(gate(draft(), "Compatible avec le format Anthropic", []).ok, true);
});

test("a savings percentage is rejected", () => {
  const g = gate(draft(), "-20% ce mois-ci", []);
  assert.equal(g.ok, false);
});

test("a superlative is rejected", () => {
  const g = gate(draft(), "Le meilleur choix", []);
  assert.equal(g.ok, false);
});

test("judge: duplicate blocks, new passes, similar needs a different angle", () => {
  const d = draft({ angle: "privacy" });
  assert.equal(judgeVerdict("duplicate", d, []).ok, false);
  assert.equal(judgeVerdict("new", d, []).ok, true);
  assert.equal(judgeVerdict("similar", d, [entry({ angle: "one-key" })]).ok, true);
  assert.equal(
    judgeVerdict("similar", d, [entry({ angle: "privacy", hook: d.hook })]).ok,
    false,
  );
});

test("each angle is chosen once, least-recently-used first, never the last", () => {
  const first = nextAngles([], 2).map((a) => a.id);
  assert.equal(first[0], "one-key");

  const second = nextAngles(["one-key"], 2).map((a) => a.id);
  assert.ok(!second.includes("one-key"), "the last angle must not repeat");

  const third = nextAngles(["one-key", "pricing-dinars"], 2).map((a) => a.id);
  assert.ok(!third.includes("pricing-dinars"));
});

test("similarity: identical is 1, unrelated is near 0", () => {
  assert.equal(similarity("abc def", "abc def"), 1);
  assert.ok(similarity("la passerelle en dinars", "le meilleur chat du monde") < 0.2);
});

test("maxSimilarity names the entry it collides with", () => {
  const h = [entry({ id: "x", hook: "Une clé pour tous les modèles", headline: "" })];
  const { score, against } = maxSimilarity(
    { hook: "Une clé pour tous les modèles", how: ["Une clé remplace trois comptes", "Formats compatibles", "Une seule facture"] },
    h,
  );
  assert.equal(score, 1);
  assert.equal(against?.id, "x");
});

test("parseDraft rejects a missing field and names it", () => {
  assert.throws(() => parseDraft('{"angle":"x","hook":"h","what":"w"}'), /cta/);
});

test("parseDraft tolerates prose around the JSON", () => {
  const d = parseDraft('Voici :\n{"angle":"x","hook":"h","what":"w","how":["a","b","c"],"cta":"c","hashtags":["#Dev"]}\nMerci.');
  assert.equal(d.hashtags[0], "Dev");
});

test("the forbidden list and the number whitelist are non-empty", () => {
  assert.ok(FORBIDDEN.length > 0);
  assert.ok(ALLOWED_NUMBERS.has("40"));
  assert.ok(!ALLOWED_NUMBERS.has("59"));
});
