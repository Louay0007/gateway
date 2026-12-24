/**
 * Invoice integration — the payment and admin detail surfaces.
 *
 * The invoice subsystem itself has its own tests (`invoice.test.ts`,
 * `invoice-verify.test.ts`). These assert the new INTEGRATION contract:
 *
 *  - the payments table joins an invoice on `activation_event_id`, never on
 *    a guessed date or an org-wide "most recent";
 *  - the customer billing page renders the invoice list;
 *  - the admin org detail renders the invoice list with verify + PDF links;
 *  - the admin-only PDF route is staff-gated and scoped by nothing BUT staff
 *    (staff have no customer org).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { adminInvoicesForPayments } from "@/lib/invoices/data";
import type { AdminInvoiceRow } from "@/lib/invoices/data";

const PORTAL = new URL("../", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(PORTAL, p), "utf8");

const invoice = (over: Partial<AdminInvoiceRow> = {}): AdminInvoiceRow => ({
  id: "11111111-1111-4111-8111-111111111111",
  number: "ZA-2026-000001",
  activationEventId: "22222222-2222-4222-8222-222222222222",
  orgName: "Example SARL",
  issuedAt: "2026-12-12T09:00:00.000Z",
  totalMillimes: 40_000,
  status: "issued",
  hasPdf: true,
  ...over,
});

describe("adminInvoicesForPayments", () => {
  it("carries the activation id through unchanged — the join key", () => {
    const row = invoice();
    const [projected] = adminInvoicesForPayments([row]);
    expect(projected?.activationEventId).toBe(row.activationEventId);
    expect(projected?.number).toBe(row.number);
    expect(projected?.totalMillimes).toBe(row.totalMillimes);
  });

  it("keeps null activation ids null rather than inventing one", () => {
    const [projected] = adminInvoicesForPayments([invoice({ activationEventId: null })]);
    expect(projected?.activationEventId).toBeNull();
  });

  it("does not leak the org name into the customer-shaped row", () => {
    const [projected] = adminInvoicesForPayments([invoice()]) as unknown as Record<string, unknown>[];
    expect(projected).not.toHaveProperty("orgName");
  });
});

describe("invoice integration — customer payment surface", () => {
  const billing = read("components/dashboard/billing-view.tsx");
  const history = read("components/dashboard/invoice-history.tsx");

  it("billing renders the customer's invoice history", () => {
    expect(billing).toContain('import { InvoiceHistory } from "@/components/dashboard/invoice-history"');
    expect(billing).toContain("<InvoiceHistory activations={activations} />");
  });

  it("invoice list reads /api/invoices and links each ready PDF", () => {
    expect(history).toContain('useApi<InvoiceListResponse>("/api/invoices")');
    expect(history).toContain('href={`/api/invoices/${invoice.id}`}');
  });

  it("a pending PDF is a badge, not a dead link", () => {
    expect(history).toContain('t("dash.invoices.generating")');
    expect(history).toContain('<Badge variant="outline">{t("dash.invoices.pending")}</Badge>');
  });
});

describe("invoice integration — admin detail surfaces", () => {
  const orgDetail = read("app/admin/(console)/orgs/[id]/page.tsx");
  const paymentsTable = read("components/admin/payment-history-table.tsx");
  const paymentsPage = read("app/admin/(console)/payments/page.tsx");
  const adminRoute = read("app/api/admin/invoices/[id]/route.ts");
  const orgsLib = read("lib/admin/orgs.ts");

  it("adminOrgDetail reads invoices alongside payments", () => {
    expect(orgsLib).toContain("listInvoices(orgId)");
    expect(orgsLib).toContain("invoices: AdminOrgInvoice[]");
  });

  it("the org drill-down loads and renders invoices", () => {
    expect(orgDetail).toContain("payments, invoices, recentAudit");
    expect(orgDetail).toContain('t("admin.org.invoices")');
    expect(orgDetail).toContain('id="invoices"');
  });

  it("the org invoice rows offer both a PDF and a verify link", () => {
    expect(orgDetail).toContain('href={`/api/admin/invoices/${invoice.id}`}');
    expect(orgDetail).toContain("/admin/invoices/verify?code=");
  });

  it("the payments table joins on the activation id", () => {
    expect(paymentsTable).toContain("invoiceFor.get(p.id)");
    expect(paymentsTable).toContain("activationEventId");
  });

  it("the payments page supplies invoices to the table", () => {
    expect(paymentsPage).toContain("listInvoicesForAdmin(100)");
    expect(paymentsPage).toContain("<PaymentHistoryTable rows={activations} invoices={invoices} />");
  });

  it("the staff PDF route is gated and has no org scope", () => {
    expect(adminRoute).toContain("requireStaff('read_only')");
    expect(adminRoute).not.toContain("requireActiveOrg");
    expect(adminRoute).toContain("adminInvoicePdf(id)");
  });
});
