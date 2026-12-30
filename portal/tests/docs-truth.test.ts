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
  PUBLIC_ORIGIN,
  CLAUDE_ENV,
  CLAUDE_SETTINGS,
} from '@/components/docs/docs-data';

const REPO_ROOT = new URL('../../', import.meta.url);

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

  it('fast and frontier are on every sellable plan; fable is Max, Unlimited and Enterprise', () => {
    // Pro is {fast, smart, frontier} + retrieval. Max and Unlimited add fable.
    // That is the only model difference in the catalog, and the cards say so.
    for (const code of ['pro', 'max', 'unlimited', 'enterprise']) {
      expect(modelsFor(code), code).toContain('fast');
      expect(modelsFor(code), code).toContain('frontier');
    }
    // The pill names the PRICED tiers; Enterprise is a contract and is
    // deliberately folded out of "Every plan" (plansFor skips it), so fable's
    // Enterprise availability is asserted against POOL_PLANS below instead.
    expect(modelsFor('pro')).not.toContain('fable');
    expect(modelsFor('max')).toContain('fable');
    expect(modelsFor('unlimited')).toContain('fable');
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
    // Exactly four plans, and the only model difference between the two
    // priced ones is Fable.
    expect(POOL_PLANS.map((p) => p.code)).toEqual(['pro', 'max', 'unlimited', 'enterprise']);
    // Retrieval aliases (embed/embed-query/rerank) retired in 0071.
    expect(models('pro')).toEqual(['fast', 'smart', 'frontier']);
    expect(models('max')).toEqual(['fast', 'smart', 'frontier', 'fable']);
    expect(models('unlimited')).toEqual(['fast', 'smart', 'frontier', 'fable']);
    expect(models('pro')).not.toContain('fable');
  });
});

describe('docs allowances match migration 0077', () => {
  it('every sellable tier publishes the prompt allowance 0077 writes', () => {
    // One message you send is one prompt. The docs must state THAT, not a
    // token count — a reader who budgets in tokens would be planning against
    // a number the wall no longer enforces.
    const prompts = readFileSync('db/migrations/0077_prompt_ladder_payg.sql', 'utf8');
    const expected: Record<string, [number, string]> = {
      pro: [1000, '1,000 prompts'],
      max: [2000, '2,000 prompts'],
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
    // Unlimited is the opposite: a published band, no published number.
    const unl = POOL_PLANS.find((x) => x.code === 'unlimited');
    expect(unl?.promptsLabel).toBe('Unlimited');
    expect(unl?.prompts).toBe(0);
    expect(unl?.priceUsdCents).toBe(8000);
    expect(unl?.priceTndMillimes).toBe(200000);
    expect(unl?.maxKeys).toBe(25);
  });

  it('the trial publishes the prompt allowance migration 0061 writes', () => {
    // 0049 (unlimited + a daily cap) is SUPERSEDED. 0061 gave the trial a
    // 50-prompt ceiling shared by chat and API, a 30M `smart` token wall behind
    // it, and dropped max_keys to 5; 0062 removes `daily_token_cap` entirely.
    // The old assertions here pinned 0049 — so the guard that exists to catch
    // docs drift was itself frozen in history. Read the live migration.
    const trial = readFileSync(
      new URL('portal/db/migrations/0061_prompt_plan_ladder.sql', REPO_ROOT),
      'utf8',
    );
    // Scoped to the trial's UPDATE block, not the whole file: 0061 also writes
    // the priced plans, and their `{"all": N}` rows must not satisfy this.
    const block = /UPDATE plans SET[\s\S]*?WHERE code = 'trial'/.exec(trial);
    expect(block, 'trial UPDATE block missing from 0061').toBeTruthy();
    const body = block![0];
    expect(body).toContain(`'{"all": 50}'::jsonb`);
    expect(body).toContain(`'{"smart": 30000000}'::jsonb`);
    expect(body).toMatch(/max_keys\s+= 5/);
    expect(body).toMatch(/trial_days\s+= 3/);

    expect(TRIAL.prompts).toBe(50);
    expect(TRIAL.tokens).toBe(30_000_000);
    expect(TRIAL.days).toBe(3);
    expect(TRIAL.maxKeys).toBe(5);
    expect(TRIAL.models).toEqual(['smart', 'frontier', 'fable']);
  });

  it('the note meters the API, and does not claim chat pauses', () => {
    // 0066: paid chat is unlimited, so the prompt wall stops the API only. The
    // note used to say "every model on that plan pauses", which contradicted
    // faq.ts on the same site. Assert the API-only framing so it cannot regress.
    expect(POOL_NOTE.toLowerCase()).toContain('one message');
    expect(POOL_NOTE.toLowerCase()).toContain('prompt');
    expect(POOL_NOTE.toLowerCase()).toContain('api');
    expect(POOL_NOTE.toLowerCase()).toContain('chat');
    expect(POOL_NOTE.toLowerCase()).not.toContain('every model on that plan pauses');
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

  it('the Anthropic origin has no /v1 suffix', () => {
    // The SDK appends /v1/messages, so a /v1 base URL becomes /v1/v1/messages
    // and 404s. This is the value every Claude Code snippet must use.
    expect(PUBLIC_ORIGIN).toBe('https://api.zaino-ai.com');
  });

  it('the Claude Code snippets point at the origin, never the /v1 base', () => {
    expect(CLAUDE_ENV).toContain(`ANTHROPIC_BASE_URL="${PUBLIC_ORIGIN}"`);
    expect(CLAUDE_ENV).not.toContain(`ANTHROPIC_BASE_URL="${PUBLIC_BASE_URL}"`);
    expect(CLAUDE_SETTINGS).toContain(`"ANTHROPIC_BASE_URL": "${PUBLIC_ORIGIN}"`);
    expect(CLAUDE_SETTINGS).not.toContain(`"ANTHROPIC_BASE_URL": "${PUBLIC_BASE_URL}"`);
  });
});

/**
 * Retrieval (embeddings & rerank) was retired in 0071.
 *
 * The section, its `EMBED_TIERS` data and its published 384-dimension
 * contract are gone: the aliases served 18 lifetime requests and cost
 * ~465 MB resident. This pins the ABSENCE so a future edit cannot quietly
 * re-document a surface the gateway no longer routes.
 */
describe('docs retrieval retirement', () => {
  it('no longer publishes an embeddings or rerank section', () => {
    const data = readFileSync(
      new URL('portal/components/docs/docs-data.ts', REPO_ROOT),
      'utf8',
    );
    expect(data).not.toMatch(/EMBED_TIERS|EMBED_DIMENSIONS/);
    const layout = readFileSync(
      new URL('portal/components/docs/docs-layout.ts', REPO_ROOT),
      'utf8',
    );
    expect(layout).not.toMatch(/id: "embeddings"/);
  });

  it('no plan or trial constant advertises a retired alias', () => {
    const data = readFileSync(
      new URL('portal/components/docs/docs-data.ts', REPO_ROOT),
      'utf8',
    );
    for (const alias of ['"embed"', '"embed-query"', '"rerank"']) {
      expect(data, `docs-data still advertises ${alias}`).not.toContain(alias);
    }
  });
});
