/**
 * Drift test — the numbers here must match the portal's.
 *
 * The marketing facts are a COPY, kept separate so this runs on another box on
 * another deploy. A copy that drifts is how a post quotes 40 DT a week after
 * the price moved to 50. This test reads the portal's source directly and
 * compares, so changing one and not the other is a red test, not a bad post
 * three weeks later.
 *
 * It parses the TypeScript with a narrow regex rather than importing it: the
 * portal's facts.ts imports `@/lib/billing/promo`, which only resolves inside
 * the Next build. Regex is honest here — if the file's literal shape changes,
 * the test fails and a human updates both sides, which is the intended outcome.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { TRIAL_DAYS, CHAT_DAILY_FREE, PLANS } from "../facts.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const PORTAL_FACTS = resolve(HERE, "../../portal/lib/pricing/facts.ts");

function portalSource(): string {
  try {
    return readFileSync(PORTAL_FACTS, "utf8");
  } catch {
    // Running marketing standalone (not inside the repo). Skip rather than
    // fail: the test's job is to catch drift when both files are present.
    return "";
  }
}

test("trial length matches the portal", (t) => {
  const src = portalSource();
  if (!src) return t.skip("portal facts.ts not found");
  const m = src.match(/export const TRIAL_DAYS = (\d+);/);
  assert.ok(m, "portal TRIAL_DAYS not found in the expected shape");
  assert.equal(Number(m![1]), TRIAL_DAYS);
});

test("free daily chat allowance matches the portal", (t) => {
  const src = portalSource();
  if (!src) return t.skip("portal facts.ts not found");
  const m = src.match(/export const CHAT_DAILY_FREE = (\d+);/);
  assert.ok(m, "portal CHAT_DAILY_FREE not found");
  assert.equal(Number(m![1]), CHAT_DAILY_FREE);
});

test("every plan price and prompt count matches the portal", (t) => {
  const src = portalSource();
  if (!src) return t.skip("portal facts.ts not found");

  for (const plan of PLANS) {
    // Find the block that names this plan, then read its four constants.
    const nameIdx = src.indexOf(`"${plan.name}"`);
    assert.ok(nameIdx > -1, `${plan.name} not found in portal facts`);
    const block = src.slice(nameIdx, nameIdx + 700);

    const tnd = block.match(/priceTndMillimes:\s*(\d+)/);
    const prompts = block.match(/prompts:\s*(\d+)/);
    const keys = block.match(/maxKeys:\s*(\d+)/);
    assert.ok(tnd && prompts && keys, `${plan.name}: fields not found`);

    assert.equal(
      Number(tnd![1]) / 1000,
      plan.tnd,
      `${plan.name} price: portal ${Number(tnd![1]) / 1000} DT vs marketing ${plan.tnd} DT`,
    );
    assert.equal(Number(prompts![1]), plan.prompts, `${plan.name} prompts`);
    assert.equal(Number(keys![1]), plan.keys, `${plan.name} maxKeys`);
  }
});
