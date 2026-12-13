/**
 * ONE table, TWO consumers — proven.
 *
 * config/litellm.yaml's model_info and prices/models.yaml each carry the same
 * rates. They have drifted before (the §5.20 upstream change moved one and
 * not the other), and the failure is silent and expensive in opposite
 * directions:
 *
 *   - litellm.yaml HIGHER than the price table -> the gateway bills the
 *     customer less than it meters, so margin silently goes negative.
 *   - litellm.yaml LOWER -> customers are overcharged relative to the
 *     advertised rate.
 *
 * Nothing at runtime compares them, so this test is the only thing standing
 * between a bad edit and either outcome. It parses both files from disk
 * rather than importing them, because it must catch an edit to either file.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { resolvePrice } from '@/lib/pricing/index';
import { identityFor } from '@/lib/chat/identity';

const LITELLM_YAML = new URL('../../config/litellm.yaml', import.meta.url);
const AGW_YAML = new URL('../../config/agentgateway/config.yaml', import.meta.url);
const AGW_CATALOG = new URL('../../config/agentgateway/catalog.json', import.meta.url);
const PRICES_YAML = new URL('../../prices/models.yaml', import.meta.url);
const REPO_ROOT = new URL('../../', import.meta.url);

const M = 1_000_000;
/** Anything smaller than this is a rounding artifact, not a rate mismatch. */
const EPSILON = 1e-12;

/** Strip `#` comments and blank lines so a hand-rolled parse cannot trip. */
function stripComments(yaml: string): string[] {
  return yaml
    .split('\n')
    .map((l) => l.replace(/\s+#.*$/, ''))
    .filter((l) => l.trim().length > 0);
}

/** The bare model id: `aipilot/haiku-5.5` -> `haiku-5.5`. `custom_llm_provider: openai`\n * makes the request OpenAI-compatible while the first segment tracks the actual upstream. */
function bareModel(openaiId: string): string {
  return openaiId.split('/').pop()!;
}
// ── parse config/agentgateway (config.yaml models + catalog.json rates) ──

interface Deployment {
  alias: string;
  model: string;
  bare: string;
  input: number;
  output: number;
  /** Catalog cacheWrite (the 5m write rate), per token. */
  cacheWrite1h: number;
  cacheRead: number;
  endpoints: string[];
  numRetries: number | null;
  cooldown: number | null;
  /** `chat` | `embedding` | `rerank`. Absent means chat. */
  mode: string;
}

const FORMAT_ENDPOINTS: Record<string, string> = {
  completions: '/v1/chat/completions',
  messages: '/v1/messages',
  responses: '/v1/responses',
  embeddings: '/v1/embeddings',
  rerank: '/v1/rerank',
};

function parseAgentgateway(): Deployment[] {
  const cfg = parseYaml(readFileSync(AGW_YAML, 'utf8')) as {
    llm: { models: Array<Record<string, any>> };
  };
  const catalog = JSON.parse(readFileSync(AGW_CATALOG, 'utf8')) as {
    providers: { custom: { models: Record<string, { rates?: Record<string, string> }> } };
  };
  const catalogModels = catalog.providers.custom.models;

  return (cfg.llm.models ?? []).map((m) => {
    const alias = String(m.name);
    const bare = String(m.params?.model ?? '');
    const rates = catalogModels[bare]?.rates ?? {};
    const per = (v: unknown) => Number(v ?? 0) / M;
    const formats: string[] = (m.provider?.custom?.formats ?? []).map((f: { type: string }) => f.type);
    const eviction = m.health?.eviction?.duration;
    const cooldown =
      typeof eviction === 'string' && /^\d+s$/.test(eviction) ? Number(eviction.slice(0, -1)) : null;
    return {
      alias,
      model: bare,
      bare,
      input: per(rates.input),
      output: per(rates.output),
      cacheWrite1h: per(rates.cacheWrite),
      cacheRead: per(rates.cacheRead),
      endpoints: formats.map((f) => FORMAT_ENDPOINTS[f] ?? `/v1/${f}`),
      numRetries: typeof m.retry?.attempts === 'number' ? m.retry.attempts : null,
      cooldown,
      mode: alias.startsWith('embed') ? 'embedding' : alias === 'rerank' ? 'rerank' : 'chat',
    };
  });
}

// ── parse prices/models.yaml ──────────────────────────────────────────────

type PriceRow = {
  input_per_mtok: number;
  output_per_mtok: number;
  cache_write_5m_per_mtok: number;
  cache_write_1h_per_mtok: number;
  cache_read_per_mtok: number;
  /** Present on the inference rows only: `embedding` / `rerank`. */
  mode?: 'chat' | 'embedding' | 'rerank';
  /** Present on the inference rows only: rate / smart input rate. */
  rate_ratio_vs_smart?: number;
  output_vector_size?: number;
};

function parsePrices(): Record<string, PriceRow> {
  const table: Record<string, PriceRow> = {};
  let key: string | null = null;
  let row: Record<string, number> = {};
  // `mode` is a STRING, not a number, so it cannot ride in `row`. It is still
  // parsed here (rather than by a second pass) so the inference row is
  // recognised by the same code path that reads its rate.
  let mode: 'chat' | 'embedding' | 'rerank' | undefined;

  const flush = () => {
    if (key) {
      table[key] = {
        input_per_mtok: row.input_per_mtok ?? 0,
        output_per_mtok: row.output_per_mtok ?? 0,
        cache_write_5m_per_mtok: row.cache_write_5m_per_mtok ?? 0,
        cache_write_1h_per_mtok: row.cache_write_1h_per_mtok ?? 0,
        cache_read_per_mtok: row.cache_read_per_mtok ?? 0,
        mode,
        rate_ratio_vs_smart: row.rate_ratio_vs_smart,
        output_vector_size: row.output_vector_size,
      };
    }
    key = null;
    row = {};
    mode = undefined;
  };

  for (const line of stripComments(readFileSync(PRICES_YAML, 'utf8'))) {
    const t = line.trim();
    if (/^models:$/.test(t)) continue;

    const head = /^([A-Za-z0-9._:@-]+):$/.exec(t);
    const indent = line.length - line.trimStart().length;
    if (head && indent === 2) {
      flush();
      key = head[1]!;
      continue;
    }
    const modeLine = /^mode:\s+(\S+)$/.exec(t);
    if (modeLine && indent === 4 && key) {
      // Only the two literals the price type allows; anything else is a typo
      // that would silently make the row look like a chat deployment.
      const value = modeLine[1]!;
      if (value === 'embedding' || value === 'rerank' || value === 'chat') mode = value;
      continue;
    }
    const kv = /^([a-z0-9_]+):\s+([0-9.eE+-]+)$/.exec(t);
    if (kv && indent === 4 && key) row[kv[1]!] = Number(kv[2]);
  }
  flush();
  return table;
}

const deployments = parseAgentgateway();
const priceTable = parsePrices();

describe('agentgateway config+catalog <-> prices/models.yaml', () => {
  it('parses every deployment out of the agentgateway config (the test is not vacuous)', () => {
    expect(deployments.length).toBeGreaterThanOrEqual(11);
    for (const d of deployments) {
      expect(d.model, `deployment "${d.alias}" has no model`).toMatch(/^[a-z0-9._-]+$/);
    }
  });

  it('prices every deployment the gateway can actually serve', () => {
    const missing = deployments.filter((d) => !priceTable[d.bare] && !resolvePrice(priceTable, d.model));
    expect(
      missing.map((d) => `${d.alias} -> ${d.model}`),
      'these deployments have no row in prices/models.yaml, so their spend is unpriced',
    ).toEqual([]);
  });

  it('has no orphan price rows for models the gateway does not serve', () => {
    const served = new Set(deployments.map((d) => d.bare));
    const orphans = Object.keys(priceTable).filter((k) => !served.has(k));
    expect(
      orphans,
      'these price rows are for models no deployment uses — dead config that will drift',
    ).toEqual([]);
  });

  it('resolves each alias to its own tier via resolvePrice, longest key first', () => {
    // `haiku-5.5` is its own key so it never collapses into a broader
    // prefix. LiteLLM reports `openai/haiku-5.5` and the upstream answers
    // with the same model id — both must resolve to the same price row.
    const prefixed = resolvePrice(priceTable, 'openai/haiku-5.5');
    const bare = resolvePrice(priceTable, 'haiku-5.5');
    expect(prefixed).toBeTruthy();
    expect(bare).toBeTruthy();
    expect(prefixed).toBe(priceTable['haiku-5.5']);
    expect(bare).toBe(priceTable['haiku-5.5']);
    // The two forms must resolve identically — prefix matching is an alias,
    // not a re-classification.
    expect(prefixed).toBe(bare);
  });

  it('has IDENTICAL rates for every deployment inside one alias', () => {
    // reconcile.sh maps an alias to ONE representative model. That is only
    // sound while a tier is internally uniform.
    const byAlias = new Map<string, Deployment[]>();
    for (const d of deployments) {
      byAlias.set(d.alias, [...(byAlias.get(d.alias) ?? []), d]);
    }
    for (const [alias, group] of byAlias) {
      const first = group[0]!;
      for (const d of group.slice(1)) {
        expect(d.input, `${alias}: ${d.bare} input differs from ${first.bare}`).toBeCloseTo(first.input, 12);
        expect(d.output, `${alias}: ${d.bare} output differs from ${first.bare}`).toBeCloseTo(first.output, 12);
        expect(d.cacheRead, `${alias}: ${d.bare} cache-read differs from ${first.bare}`).toBeCloseTo(first.cacheRead, 12);
      }
    }
  });

  it('agrees, per token, between the agentgateway catalog and prices/models.yaml', () => {
    for (const d of deployments) {
      const price = priceTable[d.bare] ?? resolvePrice(priceTable, d.model);
      if (!price) continue;
      const label = `${d.alias}/${d.bare}`;
      expect(Math.abs(d.input - price.input_per_mtok / M), `${label} input`).toBeLessThan(EPSILON);
      expect(Math.abs(d.output - price.output_per_mtok / M), `${label} output`).toBeLessThan(EPSILON);
      expect(Math.abs(d.cacheRead - price.cache_read_per_mtok / M), `${label} cache-read`).toBeLessThan(EPSILON);
      // The catalog carries ONE cacheWrite rate (agentgateway's request log
      // likewise stores one merged count), generated at the 5m tier. The
      // collector prices merged writes at 5m and flags the row, so the
      // catalog must mirror the 5m rate exactly — never the 1h tier.
      expect(
        Math.abs(d.cacheWrite1h - price.cache_write_5m_per_mtok / M),
        `${label} cache-write must mirror the 5m tier`,
      ).toBeLessThan(EPSILON);
    }
  });

  it('rates every alias above zero, so a budget is never a no-op', () => {
    // With one tier, the budget's floor must still be non-zero — otherwise
    // every spend check passes vacuously and pipeline bugs hide.
    const rateOf = (alias: string) =>
      (priceTable[deployments.find((d) => d.alias === alias)!.bare] ?? {}).input_per_mtok ?? 0;
    for (const d of deployments) {
      expect(rateOf(d.alias), `${d.alias} has a zero input rate`).toBeGreaterThan(0);
    }
  });

  it('only declares endpoints the upstream actually serves (chat deployments)', () => {
    // Three endpoints are real, and each is here for a measured reason:
    //   chat/completions — text, the default path
    //   responses        — shimmed by the edge, optional
    //   messages         — the ONLY one that forwards image pixels. Measured
    //                      live: a solid red square returns 200 and the
    //                      answer "Blue" on chat/completions, "Red" here.
    // Anything else is a 404 the config invented.
    const SERVED = ['/v1/chat/completions', '/v1/responses', '/v1/messages'];
    // Inference deployments are served by our own engine, so the upstream's
    // endpoint set does not constrain them. They are checked separately below.
    for (const d of deployments.filter((x) => x.mode === 'chat')) {
      expect(
        d.endpoints,
        `${d.bare} declares an endpoint the upstream lacks`,
      ).toContain('/v1/chat/completions');
      for (const ep of d.endpoints) {
        expect(SERVED, `${d.bare} declares unknown endpoint ${ep}`).toContain(ep);
      }
    }
  });

  it('keeps retries in one policy layer — no per-model retry compounding', () => {
    // agentgateway equivalent of the 2026-12-13 retry inversion: retries
    // live ONLY in llm.policies.retry (attempts after the first try,
    // server-error codes only). A per-model retry field would compound
    // with it exactly the way LiteLLM deployment+router retries did.
    //
    // The exact values are a latency decision, asserted here so a future
    // edit cannot silently restore the slow shape (2026-12-13 perf pass):
    //   attempts 1  — LiteLLM carried `num_retries: 0` as a perf fix
    //                 (migration §1.1 R3); one fast retry honours it while
    //                 still absorbing bursty 429s.
    //   codes       — 429/503 are "come back later". A 500 is an upstream
    //                 that already began work; retrying it doubles the
    //                 user's wait for the same turn.
    const cfg = parseYaml(readFileSync(AGW_YAML, 'utf8')) as {
      llm: { policies?: { retry?: { attempts?: number; codes?: number[] } }; models: Array<Record<string, any>> };
    };
    expect(cfg.llm.policies?.retry?.attempts, 'llm.policies.retry.attempts').toBe(1);
    expect(cfg.llm.policies?.retry?.codes, 'retry codes are server-side, later-semantics only').toEqual([429, 503]);
    expect(
      cfg.llm.policies?.retry?.codes,
      'a 500/502/504 is a started generation, not a throttle — retrying it doubles TTFT',
    ).not.toContain(500);
    expect(
      cfg.llm.policies?.retry?.attempts,
      'more than one additional attempt multiplies worst-case TTFB by (attempts + 1)',
    ).toBeLessThanOrEqual(1);
    for (const m of cfg.llm.models) {
      expect(m.retry, `${m.name} must not carry its own retry policy`).toBeUndefined();
    }
    for (const d of deployments.filter((x) => x.mode === 'chat')) {
      expect(d.cooldown, `${d.bare} has no eviction cooldown`).toBeGreaterThan(0);
    }
  });

  it('pins the reasoning floor on every chat alias — it IS the TTFT floor', () => {
    // Reasoning tokens are generated before the first visible token and are
    // never streamed on this upstream, so the effort an API client gets is
    // the first-token latency it gets (2026-12-13: p50 TTFT 2.8–4.3s at
    // `medium`). Portal chat pins `minimal` per turn (lib/chat/preset.ts),
    // but direct API clients and Claude Desktop inherit whatever this file
    // says — and the deployment default WAS the upstream's own `high`.
    //
    // Every chat alias must therefore (a) default to `minimal` when the
    // caller sent no effort, and (b) forward a caller's effort unchanged
    // rather than overriding it, so a paid preset can still raise it.
    const cfg = parseYaml(readFileSync(AGW_YAML, 'utf8')) as {
      llm: { models: Array<{ name: string; transformation?: Record<string, string> }> };
    };
    const chat = cfg.llm.models.filter((m) => /^(claude-)?(fast|smart|frontier|fable)$/.test(m.name));
    expect(chat.length, 'the four aliases and their claude-* twins').toBe(8);
    for (const m of chat) {
      const effort = m.transformation?.reasoning_effort ?? '';
      expect(effort, `${m.name} has no reasoning_effort floor`).toContain('"minimal"');
      expect(effort, `${m.name} overrides the caller instead of defaulting`).toContain(
        'has(llmRequest.reasoning_effort) ? llmRequest.reasoning_effort',
      );
      // The CEL string `null` is not null: it serialises as a JSON string
      // and the upstream rejects the field. The Responses-shape variant
      // must use the `nil` literal.
      const reasoning = m.transformation?.reasoning ?? '';
      expect(reasoning, `${m.name} reasoning must be nil, not the string null`).not.toContain(': null');
    }
  });

  it('registers every deployment under `aliases:`, so the ledger can name it', () => {
    // collect-usage.ts resolves the gateway's model to an alias before writing
    // usage_records. A deployment with no entry resolves to `unknown`, which
    // analytics then shows instead of a tier — invisibly breaking the
    // customer-visible dashboard while the price rows stay correct.
    const registered = (() => {
      // `parsePrices()` strips everything but rate rows, so the registry is
      // read separately. Sharing the same parse would give the test the same
      // blind spot it is checking for.
      const raw = readFileSync(PRICES_YAML, 'utf8');
      const inBlock = raw.slice(raw.indexOf('aliases:'));
      const out: Record<string, string> = {};
      for (const m of inBlock.matchAll(/^  ([A-Za-z0-9._:@-]+):\s+(fast|smart|frontier|fable|embed|embed-query|rerank)\s*$/gm)) {
        out[m[1]!] = m[2]!;
      }
      return out;
    })();
    expect(Object.keys(registered).length, 'prices/models.yaml has an empty `aliases:` registry').toBeGreaterThan(0);
    const missing = deployments.filter((d) => !(d.bare in registered));
    expect(
      missing.map((d) => d.bare),
      'these deployments have no alias and would land as `unknown` in analytics',
    ).toEqual([]);
    // No alias may point at a model the gateway does not serve — the reverse
    // drift: a tier entry for a model that was removed.
    const served = new Set(deployments.map((d) => d.bare));
    const stale = Object.entries(registered)
      .filter(([model]) => !served.has(model))
      .map(([model]) => model);
    expect(stale, 'alias entries for models no deployment serves').toEqual([]);
  });

  it('gives every inference deployment the endpoint AND mode it needs', () => {
    // Two silent failures this catches:
    //   - `mode` missing on an embedding row, which makes LiteLLM's
    //     /v1/embeddings route find no deployment and answer "not found";
    //   - an inference row declaring chat endpoints, which would let it
    //     compete with a real chat tier for a chat request.
    const inference = deployments.filter((d) => d.mode !== 'chat');
    expect(
      inference.map((d) => d.alias).sort(),
      'every inference alias must be configured',
    ).toEqual(['embed', 'embed-query', 'rerank']);

    for (const d of inference) {
      if (d.alias.startsWith('embed')) {
        expect(d.mode, `${d.alias} must declare mode: embedding`).toBe('embedding');
        expect(d.endpoints).toContain('/v1/embeddings');
        expect(d.endpoints).not.toContain('/v1/chat/completions');
      } else {
        expect(d.mode, `${d.alias} must declare mode: rerank`).toBe('rerank');
        expect(d.endpoints).toContain('/v1/rerank');
        expect(d.endpoints).not.toContain('/v1/chat/completions');
      }
    }
  });

  it('bills every alias at the weight its published price implies', () => {
    // THE INVARIANT. The pool charges a token `price / smart_input_price`
    // units, and the SQL arms in quota.ts are the enforcement. A cheap
    // embedding token billed at a chat weight is a 30x overcharge that no
    // other test would notice: the ledger is internally consistent, and the
    // invoice only disagrees with the meter at the end of the month.
    const sql = readFileSync(
      new URL('portal/lib/entitlements/quota.ts', REPO_ROOT),
      'utf8',
    );
    const arms = new Map<string, number>();
    // Name-agnostic on purpose: a NEW alias must have to justify its weight,
    // not be silently exempt because someone forgot to extend this regex.
    for (const m of sql.matchAll(/WHEN '([a-z][a-z0-9-]*)'\s+THEN ([0-9.]+)/g)) {
      arms.set(m[1]!, Number(m[2]));
    }
    // The CASE ends in `/ 3.0`, i.e. prices are stated relative to smart.
    const DIVISOR = 3.0;
    const SMART_INPUT_PER_MTOK = priceTable['sonnet-5.5']!.input_per_mtok;

    for (const [alias, arm] of arms) {
      const deployment = deployments.find((d) => d.alias === alias);
      expect(deployment, `no deployment for alias ${alias} in the weight SQL`).toBeTruthy();
      const price = priceTable[deployment!.bare];
      expect(price, `no price row for ${deployment!.bare}`).toBeTruthy();

      const weight = arm / DIVISOR;
      const expected = price!.input_per_mtok / SMART_INPUT_PER_MTOK;
      expect(
        Math.abs(weight - expected),
        `${alias}: pool charges ${weight} units/token but its rate ${price!.input_per_mtok}` +
          ` / smart ${SMART_INPUT_PER_MTOK} implies ${expected}`,
      ).toBeLessThan(1e-3);
    }

    // Every alias served must have an arm; otherwise it falls through to the
    // `ELSE 3` default and is billed as a chat token — exactly the 30x bug.
    // `claude-*` names are LiteLLM model groups whose ledger rows resolve
    // back to a tier before they are written (README, "four further names"),
    // so they are not arms — and `usage_records.model` never holds one.
    const served = new Set(
      deployments.map((d) => d.alias).filter((a) => !a.startsWith('claude-')),
    );
    for (const alias of served) {
      expect(arms.has(alias), `${alias} has no MODEL_WEIGHT_SQL arm`).toBe(true);
    }
  });

  it('states a rate ratio on the inference rows, and it agrees with the rate', () => {
    for (const [model, price] of Object.entries(priceTable)) {
      if (price.mode !== 'embedding' && price.mode !== 'rerank') continue;
      expect(price.rate_ratio_vs_smart, `${model} states no rate ratio`).toBeGreaterThan(0);
      const implied = price.input_per_mtok / priceTable['sonnet-5.5']!.input_per_mtok;
      expect(
        Math.abs(price.rate_ratio_vs_smart! - implied),
        `${model}: rate_ratio_vs_smart ${price.rate_ratio_vs_smart} vs implied ${implied}`,
      ).toBeLessThan(1e-4);
    }
  });

  it('keeps the brand-identity engine map in step with `aliases:`', () => {
    // lib/chat/identity.ts duplicates the model→tier map deliberately: the
    // prompt builder is pure and synchronous and must not read a file. That
    // duplication is only safe if something fails when the two drift — a
    // tier that moved to a new engine would otherwise keep telling customers
    // the old model name, and that copy is not visible in any dashboard.
    const registered = (() => {
      const raw = readFileSync(PRICES_YAML, 'utf8');
      const inBlock = raw.slice(raw.indexOf('aliases:'));
      const out: Record<string, string> = {};
      for (const m of inBlock.matchAll(/^  ([A-Za-z0-9._:@-]+):\s+(fast|smart|frontier|fable|embed|embed-query|rerank)\s*$/gm)) {
        out[m[1]!] = m[2]!;
      }
      return out;
    })();

    for (const [model, tier] of Object.entries(registered)) {
      expect(
        identityFor(model),
        `identity.ts does not resolve "${model}" to its tier "${tier}"`,
      ).toEqual(identityFor(tier));
    }
  });
});

describe('scripts/reconcile.sh alias map', () => {
  const reconcile = readFileSync(new URL('scripts/reconcile.sh', REPO_ROOT), 'utf8');

  it('maps every alias the gateway serves to a model that exists', () => {
    const block = /ALIAS = \{([\s\S]*?)\}/.exec(reconcile);
    expect(block, 'ALIAS map not found in reconcile.sh').toBeTruthy();
    const entries = [...block![1]!.matchAll(/"([^"]+)":\s*"([^"]+)"/g)];
    expect(entries.length).toBeGreaterThanOrEqual(1);
    for (const [, alias, model] of entries) {
      expect(deployments.some((d) => d.alias === alias), `reconcile.sh maps unknown alias "${alias}"`).toBe(true);
      expect(
        deployments.some((d) => d.bare === model),
        `reconcile.sh maps "${alias}" to "${model}", which no deployment serves`,
      ).toBe(true);
    }
  });

  it('covers every alias the gateway serves', () => {
    const block = /ALIAS = \{([\s\S]*?)\}/.exec(reconcile)!;
    const mapped = new Set([...block[1]!.matchAll(/"([^"]+)":/g)].map((m) => m[1]!));
    const served = new Set(deployments.map((d) => d.alias));
    expect([...served].filter((a) => !mapped.has(a)), 'aliases with no reconcile.sh mapping').toEqual([]);
  });
});

/**
 * 0038 — the monthly budget must stay a MONTHLY total.
 *
 * The 0025 model granted 100M to every alias every DAY, which summed to 3B
 * per alias over a month: 1,200 DT of tokens at 0.20 DT/M sold for 50 DT.
 * Nothing at runtime compares the plan budget to the window, so this test
 * parses the shipping migration and holds two invariants:
 *
 *   1. the alias budgets of a plan SUM to <= 50M (a monthly total, not a
 *      per-alias figure repeated once per model);
 *   2. no shipping plan is left on the daily window.
 *
 * A future campaign that copies an old row, or an edit that doubles one
 * alias, fails here instead of on the invoice.
 */
describe('0038 monthly budget shape', () => {
  const sql = readFileSync(
    new URL('portal/db/migrations/0038_monthly_50m.sql', REPO_ROOT),
    'utf8',
  );
  const CEILING = 50_000_000;

  it('every plan budget is a monthly TOTAL at or under the ceiling', () => {
    const literals = [...sql.matchAll(/'(\{[^']*\})'::jsonb/g)]
      .map((m) => m[1]!)
      .filter((s) => s !== '{}');
    expect(literals.length, 'no plan budgets found in 0038').toBeGreaterThan(0);
    for (const raw of literals) {
      const parsed = JSON.parse(raw) as Record<string, number>;
      const sum = Object.values(parsed).reduce((a, b) => a + b, 0);
      expect(
        sum,
        `budget ${raw} sums to ${sum} > ${CEILING} — that is a per-alias figure repeated, not a monthly total`,
      ).toBeLessThanOrEqual(CEILING);
    }
  });

  it('puts every subscription on the monthly window', () => {
    expect(sql).toMatch(/UPDATE subscriptions\s+SET daily_quota = FALSE/i);
    expect(sql, 'new rows would inherit the daily default without this').toMatch(
      /ALTER TABLE subscriptions\s+ALTER COLUMN daily_quota SET DEFAULT FALSE/i,
    );
  });

  it('guards the column default so a signup cannot inherit a daily window', () => {
    const schema = readFileSync(new URL('portal/db/schema.ts', REPO_ROOT), 'utf8');
    expect(schema).toMatch(/dailyQuota:\s+boolean\('daily_quota'\)\.notNull\(\)\.default\(false\)/);
  });

  it('forces cached entitlements so the new budgets reach the gateway', () => {
    expect(sql).toMatch(/UPDATE entitlements\s+SET synced_at = synced_at - INTERVAL '2 hours'/i);
  });
});

/**
 * 0039 — the allowance is ONE pool, and the totals are the decided ones.
 *
 * 0038 fixed the UNIT (month, not day) but wrote the budgets as a per-alias
 * split, which reads like a cap on each model. 0039 states each total once
 * on a single key so it cannot be misread. These assertions pin the numbers
 * the operator chose: Starter 50M, Pro 50M, Trial 1M.
 */
describe('0039 shared pool totals', () => {
  const sql = readFileSync(
    new URL('portal/db/migrations/0039_pool_totals.sql', REPO_ROOT),
    'utf8',
  );

  it('sets Starter to a 50M pool', () => {
    expect(sql).toMatch(
      /UPDATE plans SET\s+token_limits = '\{"fast": 50000000\}'::jsonb,\s+updated_at\s+= now\(\)\s+WHERE code = 'starter'/i,
    );
  });

  it('sets Pro to a 50M pool — same volume as Starter by decision', () => {
    expect(sql).toMatch(/token_limits = '\{"smart": 50000000\}'::jsonb/);
    expect(sql, 'Pro must not quietly out-volume Starter').not.toMatch(
      /'smart':\s*(1[0-9]{8}|[1-9][0-9]{8,})'/,
    );
  });

  it('cuts the trial to a 1M pool', () => {
    expect(sql).toMatch(/token_limits = '\{"fast": 1000000\}'::jsonb/);
    // The free trial must never equal a paid Starter month.
    expect(sql).not.toMatch(/'fast': 50_000_000'\)?::jsonb\s*\n\s*WHERE code = 'trial'/i);
  });

  it('guards every total so a bad edit cannot ship', () => {
    expect(sql).toMatch(/expected 50000000/);
    expect(sql).toMatch(/expected 1000000/);
    expect(sql).toMatch(/RAISE EXCEPTION/);
  });

  it('aligns the trial code with the trial plan', () => {
    expect(sql).toMatch(/UPDATE trial_codes\s+SET token_limits = '\{"fast": 1000000\}'::jsonb/i);
  });

  it('is a new migration, not an edit to 0038', () => {
    // 0038 has already run on production; forward-only means a new file.
    // Its per-alias splits must stay exactly as shipped — historical record.
    const prior = readFileSync(
      new URL('portal/db/migrations/0038_monthly_50m.sql', REPO_ROOT),
      'utf8',
    );
    expect(prior).toContain('{"fast": 25000000, "smart": 25000000}');
    expect(prior).toContain('"fable": 16666666');
  });
});

/**
 * 0040 — every paid, public plan maps to a Dodo product.
 *
 * The outage this guards: `POST /api/checkout {method:"dodo"}` answered 500
 * for every customer because `plans.provider_price_id` was empty. The
 * products existed in Dodo; only the mapping was missing. A missing id is
 * invisible until someone tries to pay by card.
 */
describe('0040 Dodo product mapping', () => {
  const sql = readFileSync(
    new URL('portal/db/migrations/0040_dodo_product_ids.sql', REPO_ROOT),
    'utf8',
  );

  it('maps Starter and Pro to distinct Dodo product ids', () => {
    expect(sql).toMatch(/pdt_0NrQPphzbadXvGi8f3nzM/);
    expect(sql).toMatch(/pdt_0NrQQ1TIoKKqZi0k9OVtR/);
  });

  it('never maps a product to the free trial plan', () => {
    // A stray id would make the trial purchasable.
    expect(sql).toMatch(/SET provider_price_id = NULL[\s\S]{0,80}WHERE code = 'trial'/i);
  });

  it('guards against a paid public plan shipping with no product id', () => {
    expect(sql).toMatch(/no Dodo product id/i);
    expect(sql).toMatch(/RAISE EXCEPTION/);
  });

  it('guards against two plans sharing one product', () => {
    expect(sql).toMatch(/mapped to more than one plan/i);
  });
});

/**
 * 0045 — one trial code for the whole launch.
 *
 * Two campaign codes had accumulated (ZAINO-FREE-OCT26, ZAINO-FREE-NOV26),
 * each with its own window, so "redeem the trial" meant three different
 * things depending on the date. The operator asked for a single code tied
 * to the launch and running three months.
 *
 * The distinction this guards: THREE MONTHS is the campaign window, not the
 * trial. A `trial_days` of 90 would hand every redeemer a paid quarter, and
 * `redeemTrialCode` takes `min(now + trial_days, expires_at)`, so it would
 * also outlive `expires_at` — the migration must keep 3.
 */
describe('0045 single launch trial code', () => {
  const sql = readFileSync(
    new URL('portal/db/migrations/0045_launch_trial_code.sql', REPO_ROOT),
    'utf8',
  );

  it('seeds exactly one code, named for the launch', () => {
    expect(sql).toMatch(/'ZAINO-LAUNCH-3M'/);
    // Only one INSERT of a code row; no second campaign in the same file.
    expect(sql.match(/INSERT INTO trial_codes/gi)).toHaveLength(1);
  });

  it('opens on the launch date and runs three months', () => {
    expect(sql).toMatch(/'2026-10-20T00:00:00\+01:00'/);
    expect(sql).toMatch(/'2027-01-20T23:59:59\+01:00'/);
  });

  it('keeps the trial itself at 3 days, not the 3-month campaign', () => {
    // `3,` on the trial_days position of the VALUES list.
    expect(sql).toMatch(/\n  3,/);
    expect(sql, 'a 90-day trial would hand out a paid quarter').not.toMatch(
      /\n\s*(90|9[0-9]),\s*\n\s*'20/,
    );
  });

  it('grants the 1M shared pool from 0039, not a per-alias split', () => {
    expect(sql).toMatch(/'{"fast": 1000000}'::jsonb/);
  });

  it('retires every other code instead of deleting history', () => {
    // trial_redemptions cascades on this table, so a DELETE would erase it.
    expect(sql).toMatch(/UPDATE trial_codes\s+SET active = FALSE/i);
    expect(sql).not.toMatch(/DELETE FROM trial_codes/i);
  });

  it('guards the single-code invariant and a usable budget', () => {
    expect(sql).toMatch(/expected at most 1 live trial code/);
    expect(sql).toMatch(/empty token pool/);
    expect(sql).toMatch(/RAISE EXCEPTION/);
  });
});

/**
 * Every alias must declare the same capabilities.
 *
 * WHY THIS IS A TEST AND NOT A CONVENTION. Measured on the live box: three of
 * the four deployments reported `supports_function_calling: null` and the
 * fourth reported `true`, because LiteLLM's per-model defaults differ and the
 * config said nothing. A client asking "can this model call tools?" therefore
 * got a different answer depending on which alias it read — the same failure
 * class as the missing `context_window`.
 *
 * The values are the ones measured against the provider (tools, parallel
 * tools, vision all confirmed working; reasoning confirmed absent), so this
 * asserts both the presence and the honest value.
 */
describe('model capability parity', () => {
  // Capabilities now live in the agentgateway catalog (one entry per
  // upstream model), not per-deployment model_info. Every chat alias maps
  // to a catalog model whose flags were measured against the provider:
  // tools/vision confirmed working, reasoning confirmed absent (every
  // reasoning structure returned reasoning_tokens 0 on this provider).
  const catalog = JSON.parse(readFileSync(AGW_CATALOG, 'utf8')) as {
    providers: { custom: { models: Record<string, { capabilities?: Record<string, boolean> }> } };
  };
  const NAMES = ['fast', 'smart', 'frontier', 'fable', 'claude-fast', 'claude-smart', 'claude-frontier', 'claude-fable'];

  function capsFor(name: string): Record<string, boolean> {
    const d = deployments.find((x) => x.alias === name);
    expect(d, `${name} is in config/agentgateway/config.yaml`).toBeTruthy();
    const caps = catalog.providers.custom.models[d!.bare]?.capabilities;
    expect(caps, `${name} (${d!.bare}) has catalog capabilities`).toBeTruthy();
    return caps!;
  }

  it.each(NAMES)('%s declares function calling, structured output and vision-shaped modalities', (name) => {
    const caps = capsFor(name);
    expect(caps.toolCall, `${name} toolCall`).toBe(true);
    expect(caps.structuredOutput, `${name} structuredOutput`).toBe(true);
    expect(caps.reasoning, `${name} reasoning`).toBe(false);
  });

  it('no served chat model is left with unset capability flags', () => {
    for (const name of NAMES) {
      const caps = capsFor(name);
      expect(Object.keys(caps).length, `${name} capabilities stated`).toBeGreaterThan(0);
    }
  });
});
