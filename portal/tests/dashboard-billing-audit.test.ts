/**
 * F3/F4/F5: three billing-surface defects that typecheck and render tests
 * cannot see. Asserted against source like `dashboard-layout.test.ts`.
 *
 * - F3: "Cancel now" named 429 as the wall's status; the engine returns 403.
 * - F4: the comparison cell called a `"/ MTok"` formatter twice, producing
 *   "$1.00 / MTok / $5.00 / MTok".
 * - F5: the token spend row claimed to be the limit that pauses the account;
 *   prompts are the quota (0061), so it must read as reporting only.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PORTAL = new URL("../", import.meta.url).pathname;
const source = readFileSync(join(PORTAL, "components/dashboard/billing-view.tsx"), "utf8");

describe("billing audit fixes", () => {
  it("F3: cancel-immediately copy names 403, not 429", () => {
    expect(source).toContain("the next request returns 403");
    expect(source).not.toContain("the next request returns 429");
  });

  it("F4: one rate formatter, with one unit, not two '/ MTok'", () => {
    expect(source).toContain("function usdRates(input: number, output: number)");
    expect(source).not.toContain("usdPerMtok(price.input)} / {usdPerMtok(price.output)");
    // Only the formatter definition remains; a literal "/ MTok /" in the
    // rendered cell would mean the two-call bug came back.
    expect(source).not.toContain("{usdRates(price.input)} / {usdRates(price.output)}");
  });

  it("F5: the token row reads as a spend allowance, not the quota", () => {
    expect(source).toContain('label: "Token spend allowance (reporting only)"');
    // The prompt row is the wall; it must still be present.
    expect(source).toContain('label: "API prompts / period"');
  });

  it("F1/F6: no query-param-trusted payment confirmation remains", () => {
    expect(source).not.toContain('search.get("state")');
    expect(source).not.toContain("justPaid");
    expect(source).toContain("isPaidActivePlan(");
  });
});
