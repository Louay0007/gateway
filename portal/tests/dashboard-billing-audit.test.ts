/**
 * The billing page is a one-job screen: apply an activation code, or see the
 * plan a code opened and when it ends. The old spend rail, comparison table,
 * payment history and cancel dialogs were removed on request; these guards
 * keep them out and keep the new pieces wired.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PORTAL = new URL("../", import.meta.url).pathname;
const source = readFileSync(join(PORTAL, "components/dashboard/billing-view.tsx"), "utf8");

describe("billing page — simple activation-code screen", () => {
  it("renders the activation code form when no paid month is running", () => {
    expect(source).toContain("ActivationCodeForm");
    expect(source).toContain("bundle.reload();");
  });

  it("shows plan timing: start, end, days left and the monthly prompt allowance", () => {
    expect(source).toContain('t("dash.billing.started")');
    expect(source).toContain('t("dash.billing.ends")');
    expect(source).toContain('t("dash.billing.daysLeft")');
    expect(source).toContain('t("dash.billing.promptsPerMonth")');
    expect(source).toContain("formatDateFr");
  });

  it("no longer renders the old detail sections", () => {
    for (const old of [
      "PlanComparisonTable",
      "PaymentHistory",
      "MetricRail",
      "QuotaPoolMeter",
      "Cancel at period end",
      "Change plan",
      "Compare plans",
      "Token spend allowance",
      "usdRates",
    ]) {
      expect(source, old).not.toContain(old);
    }
  });

  it("keeps the invoice history and the WhatsApp purchase path", () => {
    expect(source).toContain("<InvoiceHistory activations={activations} />");
    expect(source).toContain("whatsappPlanLink");
  });
});
