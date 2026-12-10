/**
 * Docs truth — the published integration guide must not contradict the
 * system it documents.
 *
 * The bug this exists to prevent, found on 2026-11-13: `/docs` listed
 * `smart` as "Pro" only while the live plan table said
 * `starter = {fast, smart}`. A developer reads the docs, calls
 * `GET /v1/models` with a Starter key, and the two disagree — at which
 * point every other number on the page (rates, limits, the meter itself)
 * becomes suspect.
 *
 * These assertions are PURE: they read the docs data module and the
 * shipping migration rather than a live database, so they run in CI
 * without Postgres. The migration is the schema-of-record for what the
 * plan table holds, which is what makes it a valid mirror.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  TIERS,
  POOL_PLANS,
  TRIAL,
  POOL_NOTE,
  CONTEXT_WINDOW,
  MAX_OUTPUT_TOKENS,
  PUBLIC_BASE_URL,
  EMBED_TIERS,
  EMBED_DIMENSIONS,
} from '@/components/docs/docs-data';

const REPO_ROOT = new URL('../../', import.meta.url);
// Pool totals (0039) plus the later trial adjustments (0047, 0049). The trial
// grant has been widened twice, so a mirror that stops at 0039 — or at 0047 —
// would lock the docs to a number the database no longer holds.
const sql = [
  '0039_pool_totals.sql',
  '0047_partner_trial_code.sql',
  '0049_partner_trial_widen.sql',
]
  .map((file) => readFileSync(new URL(`portal/db/migrations/${file}`, REPO_ROOT), 'utf8'))
  .join('\n');

describe('docs alias catalog', () => {
  it('lists exactly the four aliases the gateway serves', () => {
    expect(TIERS.map((t) => t.alias)).toEqual([
      'fast',
      'smart',
      'frontier',
      'fable',
    ]);
  });

  it('exposes no engine name at all — the alias is the whole surface', () => {
    // `poweredBy` was removed on 2026-11-13. It carried upstream family
    // names ("Zaino Haiku 5.5") in a product whose promise is that the
    // engine is swappable behind the alias. Guard the removal, so the
    // field cannot come back as a "helpful" addition.
    for (const t of TIERS) {
      expect(Object.keys(t)).not.toContain('poweredBy');
      expect(t.alias).toMatch(/^(fast|smart|frontier|fable)$/);
      const blob = JSON.stringify(t).toLowerCase();
      for (const vendor of ['haiku', 'sonnet', 'opus', 'gpt-', 'anthropic', 'openai']) {
        expect(blob, `${t.alias} mentions ${vendor}`).not.toContain(vendor);
      }
    }
  });
});

describe('docs plan mapping matches the plan table', () => {
  const modelsFor = (code: string): string[] =>
    TIERS.filter((t) => {
      const plans = t.plans.toLowerCase();
      // `smart` ships on every tier, so its row says so rather than
      // listing five names that would drift. Expand it to every code.
      if (/every plan|all plans/.test(plans)) return true;
      return plans.includes(code);
    }).map((t) => t.alias);

  // THE LADDER IS THREE TIERS SINCE 0061: pro, max, enterprise. The assertions
  // below used to name solo/starter/team/business — the five-tier shape that
  // migration retired — so they were green against a ladder the product no
  // longer sells, and /models printed those retired names to customers.
  it('smart is on every sellable plan', () => {
    for (const code of ['pro', 'max', 'enterprise']) {
      expect(modelsFor(code), code).toContain('smart');
    }
  });

  it('fast and frontier are on every sellable plan; fable is Max and Enterprise', () => {
    // Pro is {fast, smart, frontier} + retrieval. Max adds fable. That is the
    // only model difference in the catalog, and the cards say so.
    for (const code of ['pro', 'max', 'enterprise']) {
      expect(modelsFor(code), code).toContain('fast');
      expect(modelsFor(code), code).toContain('frontier');
    }
    // The pill names the PRICED tiers; Enterprise is a contract and is
    // deliberately folded out of "Every plan" (plansFor skips it), so fable's
    // Enterprise availability is asserted against POOL_PLANS below instead.
    expect(modelsFor('pro')).not.toContain('fable');
    expect(modelsFor('max')).toContain('fable');
    expect(POOL_PLANS.find((p) => p.code === 'enterprise')?.models).toContain('fable');
  });

  it('the tier pill is derived from POOL_PLANS, so it cannot name a retired plan', () => {
    const retired = ['solo', 'starter', 'team', 'business'];
    for (const t of TIERS) {
      for (const name of retired) {
        expect(t.plans.toLowerCase(), `${t.alias} pill`).not.toContain(name);
      }
    }
  });

  it('POOL_PLANS model lists agree with the same mapping', () => {
    const models = (code: string) => POOL_PLANS.find((p) => p.code === code)?.models;
    // Exactly three plans, and the only model difference between the two
    // priced ones is Fable.
    expect(POOL_PLANS.map((p) => p.code)).toEqual(['pro', 'max', 'enterprise']);
    expect(models('pro')).toEqual(['fast', 'smart', 'frontier', 'embed', 'embed-query', 'rerank']);
    expect(models('max')).toEqual(['fast', 'smart', 'frontier', 'fable', 'embed', 'embed-query', 'rerank']);
    expect(models('pro')).not.toContain('fable');
  });
});

describe('docs allowances match migration 0061', () => {
  it('every sellable tier publishes the prompt allowance 0061 writes', () => {
    // One message you send is one prompt. The docs must state THAT, not a
    // token count — a reader who budgets in tokens would be planning against
    // a number the wall no longer enforces.
    const prompts = readFileSync('db/migrations/0061_prompt_plan_ladder.sql', 'utf8');
    const expected: Record<string, [number, string]> = {
      pro: [500, '500 prompts'],
      max: [1000, '1,000 prompts'],
    };
    for (const [code, [count, label]] of Object.entries(expected)) {
      const p = POOL_PLANS.find((x) => x.code === code);
      expect(p, code).toBeDefined();
      expect(p!.prompts, code).toBe(count);
      expect(p!.promptsLabel, code).toBe(label);
      expect(prompts, code).toContain(`'{"all": ${count}}'::jsonb`);
    }
    // Enterprise is a contract: no published allowance, and the docs say so.
    const ent = POOL_PLANS.find((x) => x.code === 'enterprise');
    expect(ent?.promptsLabel).toBe('Custom');
  });

  it('the trial publishes unlimited tokens, matching the plan row', () => {
    // Unlimited is the EMPTY map, not a big number: 0049 sets the trial plan's
    // token_limits to '{}' and tokenPoolFromLimits() reads that as no wall.
    // Asserting on a magic large number here would let the docs drift from
    // whatever the migration actually wrote.
    const trial = readFileSync(
      new URL('portal/db/migrations/0049_partner_trial_widen.sql', REPO_ROOT),
      'utf8',
    );
    expect(trial).toMatch(/UPDATE plans SET[\s\S]*?token_limits\s*=\s*'\{\}'::jsonb/);
    // Scoped to 0049, not the concatenation: 0047 still contains the 4M map as
    // history, and a migration file is forward-only — rewriting it would not
    // change any database that already ran it.
    expect(trial).not.toContain('"fast": 4000000');
    expect(TRIAL.tokens).toBeNull();
    expect(TRIAL.tokensLabel).toBe('Unlimited');
    expect(TRIAL.days).toBe(3);
    expect(TRIAL.maxKeys).toBe(15);
    expect(TRIAL.models).toEqual(['smart', 'frontier', 'fable']);
  });

  it('the trial has a daily cap, because with no pool it is the only brake', () => {
    const trial = readFileSync(
      new URL('portal/db/migrations/0049_partner_trial_widen.sql', REPO_ROOT),
      'utf8',
    );
    expect(trial).toContain('daily_token_cap = 15000000');
    expect(TRIAL.dailyTokenCap).toBe(15_000_000);
  });

  it('the note explains that one message is one prompt', () => {
    // The product claim, in the docs. A reader must not have to infer it.
    expect(POOL_NOTE.toLowerCase()).toContain('one message');
    expect(POOL_NOTE.toLowerCase()).toContain('prompt');
  });
});

describe('docs technical constants', () => {
  it('context and output limits match the gateway deployment', () => {
    // Mirrored in config/litellm.yaml max_input_tokens / max_output_tokens.
    expect(CONTEXT_WINDOW).toBe(1_048_576);
    expect(MAX_OUTPUT_TOKENS).toBe(65_536);
  });

  it('the documented base URL is the production edge', () => {
    expect(PUBLIC_BASE_URL).toBe('https://api.zaino-ai.com/v1');
  });
});

/**
 * Embeddings & rerank — the section that publishes a permanent contract.
 *
 * A wrong dimension or limit here is not a doc typo: the reader sizes chunks
 * and creates a vector column from these numbers, and nothing at runtime
 * tells them the page was wrong. So each is pinned to its source.
 */
describe('docs embeddings contract', () => {
  const embed = EMBED_TIERS.find((t) => t.alias === 'embed')!;
  const embedQuery = EMBED_TIERS.find((t) => t.alias === 'embed-query')!;
  const rerank = EMBED_TIERS.find((t) => t.alias === 'rerank')!;

  it('publishes embed-query at the same width and rate as embed', () => {
    // The two are one model with two prefixes. Different numbers would mean
    // the docs describe a second model nobody configured.
    expect(embedQuery.dimensions).toBe(embed.dimensions);
    expect(embedQuery.inputPerMtok).toBe(embed.inputPerMtok);
    expect(embedQuery.maxBatch).toBe(embed.maxBatch);
  });

  it('publishes 384 dimensions, matching engine/src/embed.rs', () => {
    const rust = readFileSync(new URL('engine/src/embed.rs', REPO_ROOT), 'utf8');
    const m = /pub const EMBED_DIM: usize = (\d+);/.exec(rust);
    expect(m, 'EMBED_DIM not found in engine/src/embed.rs').toBeTruthy();
    expect(Number(m![1])).toBe(EMBED_DIMENSIONS);
    expect(embed.dimensions).toBe(EMBED_DIMENSIONS);
  });

  it('the engine knows the query model code the alias rewrites to', () => {
    const rust = readFileSync(new URL('engine/src/embed.rs', REPO_ROOT), 'utf8');
    expect(rust).toContain('EMBED_QUERY_MODEL_CODE');
    const litellm = readFileSync(new URL('config/litellm.yaml', REPO_ROOT), 'utf8');
    // LiteLLM forwards `model` verbatim; the engine keys the prefix on it.
    const m = /model: infinity\/(multilingual-e5-small-query)/.exec(litellm);
    expect(m, 'embed-query deployment missing from litellm.yaml').toBeTruthy();
    expect(rust).toContain(m![1]);
  });

  it('published limits match the engine constants', () => {
    const rust = readFileSync(new URL('engine/src/embed.rs', REPO_ROOT), 'utf8');
    const maxText = /pub const MAX_TOKENS_PER_TEXT: usize = (\d+);/.exec(rust)!;
    const maxInputs = /pub const MAX_INPUTS: usize = (\d+);/.exec(rust)!;
    const maxDocs = /pub const MAX_DOCUMENTS: usize = (\d+);/.exec(rust)!;

    expect(embed.maxInputTokensPerText).toBe(Number(maxText[1]));
    expect(rerank.maxInputTokensPerText).toBe(Number(maxText[1]));
    expect(embed.maxBatch).toBe(Number(maxInputs[1]));
    expect(rerank.maxBatch).toBe(Number(maxDocs[1]));
  });

  it('states a published rate the price table agrees with', () => {
    const prices = readFileSync(new URL('prices/models.yaml', REPO_ROOT), 'utf8');
    const embedRow = /multilingual-e5-small:\n(?:.*\n)*?\s+input_per_mtok:\s+([\d.]+)/.exec(prices)!;
    const rerankRow = /bge-reranker-v2-m3:\n(?:.*\n)*?\s+input_per_mtok:\s+([\d.]+)/.exec(prices)!;
    expect(embed.inputPerMtok).toBe(`$${Number(embedRow[1]).toFixed(2)}`);
    expect(rerank.inputPerMtok).toBe(`$${Number(rerankRow[1]).toFixed(2)}`);
  });

  it('plan availability matches migration 0057', () => {
    const migration = readFileSync(
      new URL('portal/db/migrations/0057_embedding_aliases.sql', REPO_ROOT),
      'utf8',
    );
    // `embed` on every plan; `rerank` on the company tiers only.
    expect(migration).toMatch(/code IN \('solo', 'starter', 'pro', 'team', 'business', 'trial', 'free'\)/);
    expect(migration).toMatch(/code IN \('pro', 'team', 'business'\)/);
    expect(embed.plans.toLowerCase()).toMatch(/every plan/);
    // Rerank is on every sellable plan, so the derived pill says "Every plan"
    // — it used to be a hardcoded "Pro · Team · Business". Assert the FACT
    // (rerank ships everywhere) rather than the wording that encoded it.
    expect(rerank.plans.toLowerCase()).toMatch(/every plan/);
    expect(POOL_PLANS.every((p) => p.models.includes('rerank'))).toBe(true);
  });

  it('never names the local checkpoint on the customer surface', () => {
    // "multilingual" is a plain-English property and is fine; a CHECKPOINT id
    // is not, for the same reason a chat alias never reveals its upstream
    // model — the engine must stay swappable behind the alias.
    const blob = JSON.stringify(EMBED_TIERS).toLowerCase();
    for (const checkpoint of ['intfloat', 'e5-small', 'e5-base', 'bge-reranker', 'jinaai']) {
      expect(blob, `docs mention the checkpoint "${checkpoint}"`).not.toContain(checkpoint);
    }
  });
});
