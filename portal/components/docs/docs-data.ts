/**
 * Docs data — the single source of truth for the /docs surface.
 *
 * PRODUCTION values only. Every snippet defaults to the public edge so a
 * copy-paste from the docs works from any machine.
 *
 * INVARIANT: only the four aliases (fast / smart / frontier / fable) appear
 * here. No upstream model name is rendered, exported, or embedded in any
 * snippet — the alias IS the product (HANDOFF §1). There is deliberately no
 * `poweredBy` field any more: it carried upstream family names ("Zaino
 * Haiku 5.5") that read as engine disclosure in a product whose whole
 * promise is that the engine is swappable behind the alias. Capability is
 * described by the alias and its measured volume on /models, not by a
 * vendor's name wearing ours.
 *
 * EVERY NUMBER HERE IS MIRRORED FROM THE DATABASE. If a plan's models or a
 * rate changes, this file changes with it — `portal/tests/docs-truth.test.ts`
 * fails when `TIERS[].plans` or `TIERS[].alias` disagree with the live plan
 * table, because a docs page that contradicts `GET /v1/models` is how a
 * developer decides not to trust the meter.
 */
export const PUBLIC_BASE_URL = "https://api.zaino-ai.com/v1";

/**
 * The ORIGIN the Anthropic wire format lives on — no `/v1`.
 *
 * THE BUG THIS EXISTS TO KILL. The Anthropic SDK appends `/v1/messages` to
 * whatever `ANTHROPIC_BASE_URL` holds. Pointing it at `PUBLIC_BASE_URL`
 * therefore requests `/v1/v1/messages`, which the edge answers 404 — measured,
 * and it reads like a broken key. `/docs` shipped exactly that snippet as its
 * Claude Code instructions, i.e. the primary developer-acquisition copy failed
 * for every user who pasted it. Anything that configures a client reading this
 * variable must use the origin.
 *
 * `connect-snippets.test.ts` and `docs-truth.test.ts` assert both halves: the
 * Claude Code block must name this value, and must NOT name the /v1 form.
 */
export const PUBLIC_ORIGIN = PUBLIC_BASE_URL.replace(/\/v1\/?$/, "");

export const CONTEXT_WINDOW = 1048576;
export const MAX_OUTPUT_TOKENS = 65536;

/**
 * The token allowance model (migration 0046): ONE SHARED POOL per plan.
 *
 * `poolTokens` is the plan's monthly total, in WEIGHTED units — a fast token
 * counts a third, a smart token one, a frontier or fable token five. The
 * customer spends it on any model the plan unlocks, in any proportion —
 * 30M units on one and 20M on another, or all of it on a single model.
 * There is no per-model ceiling, and the docs must never imply one: a
 * developer who reads "35M fast / 35M smart" will conclude the split is
 * enforced and stop early.
 */
export const POOL_PLANS: {
  code: string;
  label: string;
  /** Human messages per month — one message you send is one prompt (0061). */
  prompts: number;
  promptsLabel: string;
  priceUsdCents: number;
  priceTndMillimes: number;
  models: string[];
  maxKeys: number;
}[] = [
  {
    code: "pro",
    label: "Zaino Pro",
    prompts: 500,
    promptsLabel: "500 prompts",
    priceUsdCents: 1600,
    priceTndMillimes: 40000,
    models: ["fast", "smart", "frontier", "embed", "embed-query", "rerank"],
    maxKeys: 5,
  },
  {
    code: "max",
    label: "Zaino Max",
    prompts: 1000,
    promptsLabel: "1,000 prompts",
    priceUsdCents: 2900,
    priceTndMillimes: 70000,
    models: ["fast", "smart", "frontier", "fable", "embed", "embed-query", "rerank"],
    maxKeys: 10,
  },
  {
    code: "enterprise",
    label: "Enterprise",
    prompts: 0,
    promptsLabel: "Custom",
    priceUsdCents: 0,
    priceTndMillimes: 0,
    models: ["fast", "smart", "frontier", "fable", "embed", "embed-query", "rerank"],
    maxKeys: 100,
  },
];

/**
 * Trial — mirrored from migration 0061, the row that superseded 0049.
 *
 * WHAT CHANGED. 0049 gave the trial an EMPTY token map (unlimited) and leaned
 * on `daily_token_cap` as the only brake. 0061 replaced both: the trial is now
 * bounded by PROMPTS like every other tier (50, shared between chat and API
 * because it is an evaluation, not a free month), a real 30M `smart` token
 * ceiling sits behind that, and 0062 drops the daily-cap column entirely.
 *
 * Nothing renders this today. It was a landmine — the constant and its test
 * still described 0049, so the first author to reach for `TRIAL` would publish
 * a trial the database no longer grants. Kept (rather than deleted) and
 * re-pointed at 0061 so the next reader has the live shape in front of them,
 * with `docs-truth.test.ts` reading the same migration.
 */
export const TRIAL = {
  days: 3,
  /** Shared chat + API prompts. 0061 writes `prompt_limits = {"all": 50}`. */
  prompts: 50,
  /** The token ceiling behind the prompt wall — `{"smart": 30000000}`. */
  tokens: 30_000_000,
  models: ["smart", "frontier", "fable", "embed", "embed-query"],
  maxKeys: 5,
};

/** What the ceiling looks like, stated once so every section can reuse it.
 *
 * THE SECOND SENTENCE USED TO SAY the whole plan pauses when prompts run out,
 * which stopped being true at 0066: the prompt wall empties the API model list
 * only, and chat is unlimited on every paid plan (`allowed-models.ts`, and
 * `lib/content/faq.ts` states the same thing). Two live pages answering one
 * question differently is exactly the contradiction this sentence creates, so
 * it now names the API as the thing that stops. The free tier's daily chat cap
 * is the one pause left, and the FAQ covers it. */
export const POOL_NOTE =
  "One prompt is one message you send, whatever client sends it: a tool call, a retried request and a replayed history all count zero. Spend your prompts on any model your plan includes, in any proportion. They meter the API only — when they run out, the API pauses until the next period, while chat stays unlimited on a paid plan.";

/**
 * The inference aliases — `/v1/embeddings` and `/v1/rerank`.
 *
 * NOT part of `TIERS`. A chat model picker reads TIERS and must never offer
 * `embed`; a docs table reads this and must never describe a chat rate. The
 * split is the reason both lists can be accurate instead of one list being
 * qualified everywhere it is used.
 *
 * DIMENSION 384 IS A PUBLISHED CONTRACT. A customer stores these vectors in
 * their own index; changing the width silently would invalidate it. See
 * `EMBED_DIMENSIONS` and the migration/test pins.
 */
export const EMBED_DIMENSIONS = 384;

export const EMBED_TIERS: {
  alias: string;
  endpoint: string;
  mode: "embedding" | "rerank";
  inputPerMtok: string;
  dimensions: number | null;
  maxInputTokensPerText: number;
  maxBatch: number;
  /** Plans that unlock it, human-readable, pinned by docs-truth.test.ts. */
  plans: string;
  tagline: string;
}[] = [
  {
    alias: "embed",
    endpoint: "POST /v1/embeddings",
    mode: "embedding",
    inputPerMtok: "$0.10",
    dimensions: EMBED_DIMENSIONS,
    maxInputTokensPerText: 512,
    maxBatch: 64,
    plans: "Every plan",
    tagline:
      "Multilingual text embeddings for retrieval, clustering and deduplication. French, Arabic and English are first-class.",
  },
  {
    alias: "embed-query",
    endpoint: "POST /v1/embeddings",
    mode: "embedding",
    inputPerMtok: "$0.10",
    dimensions: EMBED_DIMENSIONS,
    maxInputTokensPerText: 512,
    maxBatch: 64,
    plans: "Every plan",
    tagline:
      "The same model, spelled for the text you search WITH. E5 applies a different prefix to a query than to a passage; using the wrong one is the most common retrieval regression.",
  },
  {
    alias: "rerank",
    endpoint: "POST /v1/rerank",
    mode: "rerank",
    inputPerMtok: "$0.05",
    dimensions: null,
    maxInputTokensPerText: 512,
    maxBatch: 50,
    plans: plansFor("rerank"),
    tagline:
      "A cross-encoder that rescoring a shortlist does better than cosine similarity alone — the step that decides whether RAG answers are actually relevant.",
  },
];

/**
 * Which plan names a tier's row prints.
 *
 * DERIVED, NOT TYPED. These were hardcoded strings — "Solo · Starter",
 * "Pro · Team · Business" — naming the FIVE-tier ladder that migration 0061
 * replaced with Pro / Max / Enterprise. So /models advertised plans that do
 * not exist, the pill truncated on a narrow card ("Pro · Team · Busine…"),
 * and docs-truth had to assert the stale names to stay green. Reading
 * POOL_PLANS means the pill is correct by construction on the day the ladder
 * changes, and the "every plan" case stays a phrase rather than three names
 * that would drift.
 */
export function plansFor(alias: string): string {
  const holders = POOL_PLANS.filter(
    (p) => p.models.includes(alias) && p.code !== 'enterprise',
  ).map((p) => p.label.replace('Zaino ', ''));
  if (holders.length === 0) return 'Not sold';
  if (holders.length === POOL_PLANS.filter((p) => p.code !== 'enterprise').length) {
    return 'Every plan';
  }
  return holders.join(' · ');
}

export type Tier = {
  alias: string;
  tagline: string;
  inputPerMtok: string;
  outputPerMtok: string;
  cacheReadPerMtok: string;
  plans: string;
  bestFor: string[];
  badge: string;
};

export const TIERS: Tier[] = [
  {
    alias: "fast",
    tagline: "High-volume work — drafts, classification, bulk transforms.",
    inputPerMtok: "$1.00",
    outputPerMtok: "$5.00",
    cacheReadPerMtok: "$0.10",
    plans: plansFor("fast"),
    bestFor: ["Chat & copilots", "Bulk jobs", "First drafts"],
    badge: "Cheapest",
  },
  {
    alias: "smart",
    tagline: "Everyday balanced tier — the default for most integrations.",
    inputPerMtok: "$3.00",
    outputPerMtok: "$15.00",
    cacheReadPerMtok: "$0.30",
    plans: plansFor("smart"),
    bestFor: ["Agents", "Tool calling", "Support bots"],
    badge: "Most used",
  },
  {
    alias: "frontier",
    tagline: "Mythos-class reasoning for the hardest long-running workloads.",
    inputPerMtok: "$15.00",
    outputPerMtok: "$75.00",
    cacheReadPerMtok: "$1.50",
    plans: plansFor("frontier"),
    bestFor: ["Deep reasoning", "Multi-step agents", "Hard tasks"],
    badge: "Pro",
  },
  {
    alias: "fable",
    tagline: "Longest-horizon reasoning — whole-task runs that other tiers drop.",
    inputPerMtok: "$15.00",
    outputPerMtok: "$75.00",
    cacheReadPerMtok: "$1.50",
    plans: plansFor("fable"),
    bestFor: ["Whole-task runs", "Long agents", "Deepest reasoning"],
    badge: "New",
  },
];

export function curlSnippet(base: string, model: string): string {
  return `curl ${base}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $ZAINO_API_KEY" \\
  -d '{
    "model": "${model}",
    "messages": [
      { "role": "user", "content": "Hello from Zaino — reply in one sentence." }
    ]
  }'`;
}

export function pythonSnippet(base: string, model: string): string {
  return `from openai import OpenAI

client = OpenAI(
    base_url="${base}",
    api_key="zn-...",  # or os.environ["ZAINO_API_KEY"]
)

resp = client.chat.completions.create(
    model="${model}",
    messages=[{"role": "user", "content": "Hello from Zaino!"}],
)
print(resp.choices[0].message.content)`;
}

export function typescriptSnippet(base: string, model: string): string {
  return `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${base}",
  apiKey: process.env.ZAINO_API_KEY, // zn-…
});

const resp = await client.chat.completions.create({
  model: "${model}",
  messages: [{ role: "user", content: "Hello from Zaino!" }],
});
console.log(resp.choices[0]?.message?.content);`;
}

/**
 * The Anthropic SDK snippet. `base` arrives as `PUBLIC_BASE_URL` (with `/v1`)
 * from the shared quickstart toggle, but the SDK appends `/v1/messages` to it —
 * so this strips the suffix, exactly as `docs-migration.tsx` and the README do.
 * Without it the snippet requests `/v1/v1/messages` and 404s.
 */
export function anthropicSnippet(base: string, model: string): string {
  const origin = base.replace(/\/v1\/?$/, "");
  return `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  baseURL: "${origin}",
  apiKey: process.env.ZAINO_API_KEY, // zn-…
});

const msg = await client.messages.create({
  model: "${model}",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Hello from Zaino!" }],
});
console.log(msg);`;
}

export function responsesSnippet(base: string, model: string): string {
  return `curl ${base}/responses \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $ZAINO_API_KEY" \\
  -d '{
    "model": "${model}",
    "input": "Hello from Zaino — reply in one sentence."
  }'`;
}

export const CODEX_TOML = `# ~/.codex/config.toml — Zaino as a Codex provider.
# Verified with codex-cli 0.156.1 (Responses API only).

[model_providers.zaino]
base_url = "${PUBLIC_BASE_URL}"
env_key = "ZAINO_API_KEY"
wire_api = "responses"

[models.fast]
model_provider = "zaino"
model_context_window = ${CONTEXT_WINDOW}
model_max_output_tokens = ${MAX_OUTPUT_TOKENS}

[models.smart]
model_provider = "zaino"
model_context_window = ${CONTEXT_WINDOW}
model_max_output_tokens = ${MAX_OUTPUT_TOKENS}

[models.frontier]
model_provider = "zaino"
model_context_window = ${CONTEXT_WINDOW}
model_max_output_tokens = ${MAX_OUTPUT_TOKENS}

[models.fable]
model_provider = "zaino"
model_context_window = ${CONTEXT_WINDOW}
model_max_output_tokens = ${MAX_OUTPUT_TOKENS}`;

export const CODEX_RUN = `export ZAINO_API_KEY='zn-…'

# The model override is REQUIRED — without it Codex sends its
# global default, which the gateway correctly rejects with 403.
codex -c model_provider=zaino -c model=fast`;

/**
 * Claude Code — the Anthropic-format wiring. `ANTHROPIC_BASE_URL` takes the
 * ORIGIN, not `PUBLIC_BASE_URL`: the SDK appends `/v1/messages`, so the /v1
 * form lands on `/v1/v1/messages` and 404s (measured). This is the single most
 * copy-pasted block on the page, so it is the one the tests pin hardest.
 */
export const CLAUDE_ENV = `export ANTHROPIC_BASE_URL="${PUBLIC_ORIGIN}"
export ANTHROPIC_AUTH_TOKEN="zn-…"

# Pick the tier Claude Code should drive (any plan: fast | smart | frontier).
export ANTHROPIC_MODEL="fast"`;

export const CLAUDE_SETTINGS = `{
  // ~/.claude/settings.json — point Claude Code at Zaino.
  // Credentials come from the environment (ANTHROPIC_AUTH_TOKEN),
  // never from this file.
  "env": {
    "ANTHROPIC_BASE_URL": "${PUBLIC_ORIGIN}",
    "ANTHROPIC_MODEL": "fast"
  }
}`;
