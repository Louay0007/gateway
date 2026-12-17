/**
 * Pricing facts — the page, the migrations and the copy must agree.
 *
 * The failure mode these guard is not a crash. It is a buyer reading three
 * numbers on one screen, finding that one is stale, and deciding we are
 * careless with money. That happened here three separate times: 59/307 DT
 * against a live 50/90, 80M/32M against a live 100M/day, and a Halloween
 * discount advertised two weeks after it closed.
 *
 * Since 0046 the catalog is a five-tier ladder (plus a hidden trial), so
 * these no longer assert "two plans with equal pools". They assert the
 * properties a ladder has to keep: every tier states a pool and a price,
 * and each step is an upgrade.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import {
  PLAN_CODES,
  PLAN_FACTS,
  FEATURED_PLAN,
  RATES,
  COMPARISON,
  PRICING_FAQ,
} from '@/lib/pricing/facts';

const PORTAL = new URL('../', import.meta.url).pathname;
const REPO = new URL('../../', import.meta.url);

const poolSql = readFileSync(
  new URL('portal/db/migrations/0039_pool_totals.sql', REPO),
  'utf8',
);
const ladderSql = readFileSync(
  new URL('portal/db/migrations/0046_plan_ladder.sql', REPO),
  'utf8',
);

/**
 * Look a tier up by code. The `!` is honest here: PLAN_FACTS is a module
 * constant and the first test in this file pins its codes, so a missing
 * entry is already a failure with a better message than a TypeError.
 */
const plan = (code: string) => PLAN_FACTS.find((p) => p.code === code)!;

/** The prompt allowance each tier ships (0061) — the ladder's shape now. */
const EXPECTED_PROMPTS: Record<string, number> = {
  pro: 500,
  max: 1000,
};

const promptSql = readFileSync(
  new URL('portal/db/migrations/0061_prompt_plan_ladder.sql', REPO),
  'utf8',
);

describe('plan facts match the database', () => {
  it('publishes exactly the three sellable tiers, in price order', () => {
    expect(PLAN_FACTS.map((p) => p.code)).toEqual([...PLAN_CODES]);
    // Cheapest first. `listPlans()` sorts by `plans.sort_order`, and
    // 0046 numbers them in this order, so a mismatch here means somebody
    // reordered one list and not the other.
    // Every sellable tier is priced and ascending; Enterprise is unpriced and
    // must sit LAST, not first, because a 0 would otherwise sort to the top
    // and read as the cheapest plan on the page.
    const priced = PLAN_FACTS.filter((p) => p.priceTndMillimes > 0);
    const unpriced = PLAN_FACTS.filter((p) => p.priceTndMillimes === 0);
    expect(unpriced.map((p) => p.code)).toEqual(['enterprise']);
    const prices = priced.map((p) => p.priceTndMillimes);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    // And the unpriced tier is the last entry, so PLAN_FACTS order is render
    // order.
    expect(PLAN_FACTS.at(-1)!.code).toBe('enterprise');
  });

  it('states the prompt allowance 0061 writes for each tier', () => {
    for (const [code, prompts] of Object.entries(EXPECTED_PROMPTS)) {
      expect(plan(code).prompts, code).toBe(prompts);
      // And the migration really writes it, so this file cannot drift into
      // fiction while the database stays behind.
      // The allowance is written once per tier. Pro is an UPDATE in place
      // (18 subscriptions reference it); Max is an INSERT. Both must state the
      // exact number the card shows.
      expect(promptSql, code).toContain(`'{"all": ${prompts}}'::jsonb`);
      expect(promptSql, code).toContain(`'${code}'`);
    }
    // Enterprise carries no published number, and the card prints
    // "Let's talk" for exactly that reason.
    expect(plan('enterprise').prompts).toBeNull();
  });

  it('the trial stays at 1M — it is not a sellable tier', () => {
    // 0039 dropped it from 50M; 0046 pins it. A "free 10M trial" appeared
    // in a draft of the pricing model and was declined — 1M is the decision.
    expect(poolSql).toContain('{"fast": 1000000}');
    expect(ladderSql).toContain('{"fast": 1000000}');
    expect(PLAN_CODES).not.toContain('trial');
  });

  it('plan model lists match the catalog', () => {
    // Solo and Starter are retired: no longer public, no longer on any page.
    // Zaino Pro adds Frontier; Zaino Max adds Fable. That split is the only
    // thing separating the two tiers, so it is pinned. The retrieval aliases
    // (embed, embed-query, rerank) were retired in 0071.
    expect(plan('pro').models).toEqual(['fast', 'smart', 'frontier']);
    expect(plan('max').models).toEqual(['fast', 'smart', 'frontier', 'fable']);
    expect(plan('pro').models).not.toContain('fable');
    expect(plan('max').models).toContain('fable');
  });

  it('prices match the ladder', () => {
    expect([plan('pro').priceUsdCents, plan('pro').priceTndMillimes]).toEqual([1600, 40000]);
    expect([plan('max').priceUsdCents, plan('max').priceTndMillimes]).toEqual([2900, 70000]);
    // Enterprise is a conversation, not a price. A zero here is the honest
    // encoding of "no published number", and the card reads it as such.
    expect([plan('enterprise').priceUsdCents, plan('enterprise').priceTndMillimes]).toEqual([0, 0]);
  });

  it('carries the key counts the founder specified', () => {
    expect(plan('pro').maxKeys).toBe(5);
    expect(plan('max').maxKeys).toBe(10);
    expect(plan('enterprise').maxKeys).toBe(100);
  });

  it('Zaino Max is the larger allowance than Zaino Pro', () => {
    expect(plan('max').prompts!).toBeGreaterThan(plan('pro').prompts!);
    expect(plan('max').maxKeys).toBeGreaterThan(plan('pro').maxKeys);
  });
});

describe('the ladder is a ladder', () => {
  it('Zaino Max is strictly bigger and better value than Zaino Pro', () => {
    // The only two priced tiers, and the upgrade has to be rational on both
    // counts: more prompts AND a lower price per prompt.
    expect(plan('max').priceTndMillimes).toBeGreaterThan(plan('pro').priceTndMillimes);
    expect(plan('max').prompts!).toBeGreaterThan(plan('pro').prompts!);
    expect(plan('max').maxKeys).toBeGreaterThan(plan('pro').maxKeys);
  });

  it('Max is cheaper per prompt than Pro', () => {
    // The property that makes an upgrade rational. 40/500 = 0.080 DT per
    // prompt, 70/1000 = 0.070 — Max is 12.5% better per prompt and adds
    // Fable, so nobody is asked to pay more for less.
    const perPrompt = (code: 'pro' | 'max') =>
      plan(code).priceTndMillimes / plan(code).prompts!;
    expect(perPrompt('max')).toBeLessThan(perPrompt('pro'));
  });

  it('one prompt is one message on every self-serve tier', () => {
    // The whole product claim. A tier that counted differently would make
    // the comparison table a lie.
    const usage = COMPARISON.find((g) => g.group === 'Usage')!;
    const row = usage.rows.find((r) => r.label === 'One prompt is')!;
    for (const code of PLAN_CODES) {
      expect(row.values[code], code).toBe('1 message');
    }
    const toolRow = usage.rows.find((r) => r.label === 'Counts tool calls and retries')!;
    for (const code of PLAN_CODES) {
      expect(toolRow.values[code], code).toBe('No');
    }
  });

  it('the featured plan is one we actually sell', () => {
    expect(PLAN_CODES).toContain(FEATURED_PLAN);
  });
});

describe('the comparison table', () => {
  it('is grouped by job, in the order a buyer asks', () => {
    expect(COMPARISON.map((g) => g.group)).toEqual([
      'Usage',
      'Models',
      'Account',
      'Payment',
    ]);
  });

  it('every row answers for every plan — never an empty cell', () => {
    for (const group of COMPARISON) {
      for (const row of group.rows) {
        for (const code of PLAN_CODES) {
          expect(row.values[code], `${row.label} / ${code}`).toBeTruthy();
        }
      }
    }
  });

  it('states that failed requests are never billed', () => {
    const usage = COMPARISON.find((g) => g.group === 'Usage')!;
    const row = usage.rows.find((r) => r.label === 'Failed requests billed');
    for (const code of PLAN_CODES) {
      expect(row?.values[code]).toBe('Never');
    }
  });

  it('does not promise a card on a plan that has no card product', () => {
    // A plan with no `provider_price_id` has no Dodo product, so a "Yes" here
    // is a checkout button that 500s — worse than an honest dash until the
    // products exist. Zaino Pro and Max are the two paid tiers meant to carry
    // a card; Enterprise is invoiced.
    const payment = COMPARISON.find((g) => g.group === 'Payment')!;
    const card = payment.rows.find((r) => r.label === 'Card')!;
    expect(card.values.pro).toBe('Yes');
    expect(card.values.max).toBe('Yes');
    // Invoiced, not "—": a dash reads as "no way to pay" beside a column
    // that already offers a transfer.
    expect(card.values.enterprise).toBe('Invoiced');
  });

  it('states the key counts the plan cards state', () => {
    // The comparison table said 15/30 while the cards said 5/10 — the one
    // number a buyer compares down the page, disagreeing with itself. Both
    // are now pinned to PLAN_FACTS.maxKeys, which is what the catalog holds.
    const account = COMPARISON.find((g) => g.group === 'Account')!;
    const keys = account.rows.find((r) => r.label === 'API keys')!;
    for (const code of PLAN_CODES) {
      expect(keys.values[code], code).toBe(String(plan(code).maxKeys));
    }
  });

  it('never leaves a payment cell empty', () => {
    // `Cell` renders "—" as a dash and "Yes" as a tick; an empty string
    // renders as nothing at all, which reads as a missing answer.
    const payment = COMPARISON.find((g) => g.group === 'Payment')!;
    for (const row of payment.rows) {
      for (const code of PLAN_CODES) {
        expect(row.values[code], `${row.label} / ${code}`).not.toBe('');
      }
    }
  });
});

/**
 * 0063 — every "Card: Yes" plan must actually have a product.
 *
 * The outage this guards: 0061 rebuilt the ladder and re-created `max`
 * without a `provider_price_id`, so the comparison table advertised a card on
 * a plan whose checkout answered 500. The sibling defect was worse and
 * quieter — `pro` kept 0040's $30 product after being repriced to $16, so a
 * card customer was charged nearly double the printed price.
 *
 * Reading the migration rather than the database is deliberate: this has to
 * fail in CI, before a deploy, which is where both defects shipped from.
 */
describe('0063 card products', () => {
  const sql = readFileSync(
    new URL('portal/db/migrations/0063_card_rail_products.sql', REPO),
    'utf8',
  );

  it('maps both priced plans to their own product', () => {
    expect(sql).toMatch(/pdt_0NtiHstqK2n0cFBfg5b8c[\s\S]{0,80}'pro'/);
    expect(sql).toMatch(/pdt_0NtiHszBxvKjBZHOeTu3H[\s\S]{0,80}'max'/);
  });

  it('leaves Enterprise and the trial unbuyable', () => {
    // A product on Enterprise would let a quoted plan be bought at whatever
    // that product carries; a product on the trial would make it purchasable.
    expect(sql).toMatch(/provider_price_id = NULL[\s\S]{0,120}'enterprise'/);
    expect(sql).toMatch(/provider_price_id = NULL[\s\S]{0,120}'trial'/);
  });

  it('refuses a paid public plan with no product, and a shared one', () => {
    // A missing id is a 500 for every card customer; a shared id charges one
    // plan the other's price.
    expect(sql).toMatch(/paid public plans with no Dodo product id/);
    expect(sql).toMatch(/one product mapped to more than one plan/);
    expect(sql).toMatch(/RAISE EXCEPTION/);
  });

  it('is the mapping the catalogue prices', () => {
    // The product prices were created from PLAN_FACTS: 1600 and 2900 cents.
    // If a plan is repriced, this migration is stale and the card rail is
    // charging the old number — which is exactly what went unnoticed before.
    expect(plan('pro').priceUsdCents).toBe(1600);
    expect(plan('max').priceUsdCents).toBe(2900);
    expect(sql).toContain('1600 USD, recurring monthly');
    expect(sql).toContain('2900 USD, recurring monthly');
  });
});

describe('the rates table', () => {
  it('publishes input, output and cache-read for all four aliases', () => {
    expect(RATES.map((r) => r.alias)).toEqual(['fast', 'smart', 'frontier', 'fable']);
    for (const r of RATES) {
      expect(r.input).toBeGreaterThan(0);
      expect(r.output).toBeGreaterThanOrEqual(r.input);
      expect(r.cacheRead).toBeGreaterThan(0);
    }
  });
});

describe('the FAQ does the trust work', () => {
  it('answers the trust questions in the negative', () => {
    // The three things a buyer checks before paying: what a prompt is, that
    // failures are free, and that tool traffic is not billed. Each must be an
    // explicit NO, not an implication.
    const joined = PRICING_FAQ.map((f) => `${f.q} ${f.a}`).join(' ').toLowerCase();
    expect(joined).toContain('one message you send');
    expect(joined).toContain('failed requests');
    expect(joined).toContain('never consumes a prompt');
    expect(joined).toContain('tool');
    expect(joined).toMatch(/no\./);
  });

  it('has a "which plan" question with a named persona', () => {
    const q = PRICING_FAQ.find((f) => /which plan/i.test(f.q));
    expect(q).toBeDefined();
    expect(q!.a.length).toBeGreaterThan(40);
  });

  it('never sells seats again', () => {
    // 0044_remove_seats deleted per-seat pricing because no request path
    // can grant a second person a key. The ladder is a ladder of POOLS and
    // KEYS; a "seats" claim in the copy is a promise the code cannot keep,
    // so the FAQ must not start describing one again.
    expect(PRICING_FAQ.some((f) => /seat/i.test(f.q) || /seat/i.test(f.a))).toBe(false);
  });

  it('never sells seats anywhere else in the facts module either', () => {
    // The check above only read PRICING_FAQ, so a "Priced per seat" line in a
    // plan description shipped and rendered on /pricing for as long as the
    // facts module existed. Every customer-facing string in this file is
    // covered now, because the seat feature is gone and no surface may
    // advertise it.
    const copy = PLAN_FACTS.flatMap((p) => [p.name, p.forWhom, p.headline])
      .concat(COMPARISON.flatMap((g) => [g.group, ...g.rows.flatMap((r) => [r.label, ...Object.values(r.values)])]))
      .join(' ');
    expect(copy).not.toMatch(/seat/i);
  });

  it('is between 8 and 12 questions', () => {
    expect(PRICING_FAQ.length).toBeGreaterThanOrEqual(8);
    expect(PRICING_FAQ.length).toBeLessThanOrEqual(12);
  });
});

describe('no upstream model name reaches a customer surface', () => {
  const VENDOR = /\b(Haiku|Sonnet|Opus|GPT-6|Astra|Anthropic|OpenAI)\b/;

  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.next') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (name.endsWith('.tsx')) out.push(full);
    }
    return out;
  }

  it('holds across marketing and dashboard components', () => {
    const files = [
      ...walk(join(PORTAL, 'components/marketing')),
      ...walk(join(PORTAL, 'components/dashboard')),
    ];
    const offenders: string[] = [];
    for (const f of files) {
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        // A comment explaining the removal is documentation, not a surface.
        if (/^\s*(\*|\/\/)/.test(line)) continue;
        // A WIRE-FORMAT statement is nominative use, not branding: "the
        // OpenAI and Anthropic wire formats", "OpenAI- and
        // Anthropic-compatible". ATTRIBUTION.md establishes this, and the
        // line must stay a compatibility claim — no logo, no "partnership",
        // no "official".
        if (/compatible|wire format/i.test(line)) continue;
        if (VENDOR.test(line)) {
          offenders.push(`${f.replace(PORTAL, '')}: ${line.trim().slice(0, 70)}`);
        }
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });
});
