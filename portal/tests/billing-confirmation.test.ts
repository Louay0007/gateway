/**
 * F1/F6: the "payment received" banner is derived, never trusted from a URL.
 *
 * The old implementation compared `b?.state === "active"` with itself — a
 * tautology that made every active plan (including trials and dev plans with
 * no payment row) claim money had arrived. It also read `?state=active`, so
 * a bookmark could manufacture a confirmation. Both are asserted here.
 */
import { describe, it, expect } from "vitest";

import { isPaidActivePlan } from "@/lib/billing/confirmation";

describe("isPaidActivePlan", () => {
  it("active subscription with a paid row confirms", () => {
    expect(isPaidActivePlan("active", [{ status: "paid" }], false)).toBe(true);
  });

  it("active with only unfinished payments confirms nothing", () => {
    expect(
      isPaidActivePlan("active", [{ status: "proof_submitted" }, { status: "expired" }], false),
    ).toBe(false);
  });

  it("active with no payment row confirms nothing", () => {
    expect(isPaidActivePlan("active", [], false)).toBe(false);
  });

  it("a trialing plan never confirms, even with a paid row", () => {
    expect(isPaidActivePlan("trialing", [{ status: "paid" }], false)).toBe(false);
  });

  it("past_due / pending / canceled / paused never confirm", () => {
    for (const state of ["past_due", "pending", "canceled", "paused"]) {
      expect(isPaidActivePlan(state, [{ status: "paid" }], false)).toBe(false);
    }
  });

  it("no subscription never confirms", () => {
    expect(isPaidActivePlan(null, [{ status: "paid" }], false)).toBe(false);
  });

  it("while payments are loading, stay quiet rather than flash", () => {
    expect(isPaidActivePlan("active", [{ status: "paid" }], true)).toBe(false);
  });
});
