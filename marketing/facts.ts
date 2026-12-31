/**
 * The facts a post may state — and the only numbers it may print.
 *
 * WHY A SECOND COPY OF NUMBERS THAT ALREADY EXIST IN portal/lib/pricing/facts.ts.
 * This runs on a different box, on a different deploy, and must not depend on
 * the portal's build. A copy that silently drifts is worse than no copy, so
 * tests/facts-drift.test.ts reads the portal file and fails when a price, a
 * prompt count or the trial length stops matching. Change a number in one
 * place and the test tells you where the other one is.
 *
 * WHAT MAY NEVER APPEAR. Vendor model names, and any word implying we are a
 * partner of the companies whose formats we speak. The portal's own FAQ says
 * compatibility "does not imply any partnership with, endorsement by, or
 * affiliation with those vendors" — a post that says otherwise is a claim the
 * business does not want to be held to. FORBIDDEN enforces that.
 */

export interface Plan {
  name: string;
  tnd: number;
  usd: number;
  prompts: number;
  keys: number;
  models: string[];
}

export const TRIAL_DAYS = 3;
export const CHAT_DAILY_FREE = 30;

export const PLANS: Plan[] = [
  { name: "Zaino Pro", tnd: 40, usd: 16, prompts: 1000, keys: 5, models: ["Fast", "Smart", "Frontier"] },
  { name: "Zaino Max", tnd: 70, usd: 29, prompts: 2000, keys: 10, models: ["Fast", "Smart", "Frontier", "Fable"] },
];

/** The one-line promise. Short on purpose: it is the "what" slot of a post. */
export const WHAT =
  "une passerelle LLM : une seule clé pour plusieurs modèles, facturée en dinars";

export const WIRE_FORMATS = ["OpenAI", "Anthropic"];

/** What counts as a prompt. The product's sharpest distinction. */
export const PROMPT_RULES = [
  "un message que vous envoyez = un prompt",
  "un tool call, un retry, une conversation rejouée = 0 prompt",
  "seule une inférence réussie compte ; un échec ne consomme rien",
];

export const PRIVACY = [
  "le journal d'usage garde les tokens et le coût, jamais le contenu",
  "aucun entraînement sur vos données",
  "TLS de bout en bout",
];

export const URL = "zaino-ai.com";

/**
 * Every number a caption is allowed to contain.
 *
 * Gate 3 scans the draft for \d+ and rejects anything absent here. It is
 * intentionally a whitelist and not a blacklist: a price that is missing from
 * this set is a price the post cannot quote, which is the safe direction. The
 * four-digit years are listed so a date in a hashtag or CTA does not trip it.
 */
export const ALLOWED_NUMBERS: ReadonlySet<string> = new Set([
  "3",     // trial days
  "30",    // free messages / day
  "40",    // Pro, DT
  "16",    // Pro, USD reference
  "1000",  // Pro prompts
  "5",     // Pro keys
  "70",    // Max, DT
  "29",    // Max, USD reference
  "2000",  // Max prompts
  "10",    // Max keys
  "2025",
  "2026",
]);

/**
 * Patterns that must not appear in a caption, with the reason each is banned.
 * Gate 3 tests every one and names the match in the rejection.
 *
 * `allowBefore` is why this is data and not one alternation: the vendor names
 * are legal as a compatibility statement ("compatible avec le format
 * Anthropic") and illegal as an affiliation claim ("un partenariat avec
 * Anthropic", "propulsé par Claude"). A raw regex cannot make that call from
 * the word alone, so each match is checked against the text in front of it.
 */
export interface ForbiddenRule {
  re: RegExp;
  why: string;
  /**
   * If the text immediately around the match (60 chars either side) matches
   * this, the hit is allowed. Both sides matter: French puts the qualifier
   * after the noun ("format compatible avec Anthropic") as often as before
   * ("compatible avec le format Anthropic"), and a list puts the compat word
   * at the end of two vendors ("formats OpenAI et Anthropic compatibles").
   */
  allowAround?: RegExp;
}

export const FORBIDDEN: ForbiddenRule[] = [
  {
    re: /\b(Sonnet|Opus|Haiku|GPT-?\d+(?:\.\d+)?|Claude|Gemini|Llama)\b/i,
    why: "vendor model name — we sell tiers (Fast/Smart/Frontier/Fable), not the model behind them",
  },
  {
    re: /\b(partenariat|partenaire|partner|officiel|official|powered by|propulsé par|en partenariat|affilié|affiliation)\b/i,
    why: "implies a partnership or affiliation we do not have",
  },
  {
    re: /\b(OpenAI|Anthropic)\b/i,
    why: "vendor name used outside a compatibility statement",
    // Legal only when the sentence frames it as wire compatibility.
    allowAround: /\b(compatible|compatibles|compatibilité|format|formats|wire|protocole|standard)\b/i,
  },
  {
    re: /\b(gratuit à vie|free forever|illimité gratuit|unlimited free)\b/i,
    why: "a promise the free tier does not make (30 messages/day, no keys)",
  },
  {
    re: /\b(économisez|save|réduction|discount|promo|promotion)\b|%/i,
    why: "a discount or savings claim is not verifiable from the facts file",
  },
  {
    re: /\b(le moins cher|cheapest|meilleur|best|n°1|#1|leader|first)\b/i,
    why: "unverifiable superlative",
  },
];
