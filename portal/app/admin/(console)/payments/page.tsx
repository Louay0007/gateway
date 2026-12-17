import type { Metadata } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { AdminEmptyState, AdminHeader, AdminPage, AdminStat } from "@/components/admin/stat-card";
import { PaymentHistoryTable } from "@/components/admin/payment-history-table";
import { listFailedEvents } from "@/lib/admin/payments";
import { listCardPaymentHistory } from "@/lib/admin/payments";
import { adminInvoicesForPayments, listInvoicesForAdmin } from "@/lib/invoices/data";

export const metadata: Metadata = { title: "Payments" };
export const dynamic = "force-dynamic";

/**
 * /admin/payments — card revenue, and the failed-webhook backlog.
 *
 * ONE RAIL NOW. The manual dinar rail was deleted on 2026-12-13, and
 * migration 0070 dropped its payment table. What is left is Dodo:
 * a hosted checkout where we store the subscription and one `billing_events`
 * row per webhook, and the money lives at Dodo.
 *
 * THAT MEANS THIS PAGE CANNOT BE A LEDGER OF AMOUNTS. It would be arithmetic
 * over data we do not hold. What it can do — and the thing no screen could do
 * before — is show every activation this platform recorded, plus every webhook
 * that failed to activate one. The link to the Dodo dashboard is where the
 * amounts are, and the footer says so rather than leaving a reader to wonder.
 *
 * THE BACKLOG IS THE POINT. `billing_events` was written by every webhook and
 * read by NO screen, so an event that failed five times was invisible: the
 * subscription simply never activated, and the customer was told to try again.
 */
export default async function AdminPaymentsPage() {
  const [activations, failed, invoiceRows] = await Promise.all([
    listCardPaymentHistory({ limit: 50 }),
    // A bounded read: this is a "look at the problem" list, not an export.
    listFailedEvents(5),
    listInvoicesForAdmin(100),
  ]);
  const invoices = adminInvoicesForPayments(invoiceRows);

  return (
    <AdminPage>
      <AdminHeader
        title="Payments"
        description="Card activations across all accounts, the invoice issued for each, and the webhooks that never completed. Charge amounts live in the Dodo dashboard."
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <AdminStat
          label="Activations"
          value={activations.length}
          hint="Recorded subscription activations"
        />
        <AdminStat
          label="Failed webhooks"
          value={failed.length}
          hint={
            failed.length > 0
              ? "Unprocessed events — a subscription may not have activated"
              : "Nothing stuck"
          }
          tone={failed.length > 0 ? "danger" : "neutral"}
        />
        <AdminStat
          label="Rail"
          value="Dodo"
          hint="Cards, USD — hosted checkout"
        />
      </dl>

      {failed.length > 0 ? (
        <div className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <h2 className="text-sm font-medium">Webhooks that never completed</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            These arrived from the payment provider and were never processed. The customer&apos;s
            subscription may not have activated, so they will have been told to try again.
          </p>
          <ul className="mt-3 grid gap-2">
            {failed.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-2 text-xs">
                <Badge variant="outline">{e.provider}</Badge>
                <span className="font-mono">{e.id}</span>
                <span className="text-muted-foreground">
                  {e.attempts} attempt{e.attempts === 1 ? "" : "s"} · {e.ageHours}h old
                  {e.lastError ? ` · ${e.lastError}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6">
        {activations.length === 0 ? (
          <AdminEmptyState>No card activations have been recorded yet.</AdminEmptyState>
        ) : (
          <PaymentHistoryTable rows={activations} invoices={invoices} />
        )}
      </div>

      <p className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">Charges are not on this page.</strong>{" "}
        Dodo is a hosted checkout — we store the subscription and the webhook event, never the
        charge amount. What we DO hold is the invoice issued for each activation, linked in the
        table above and listed on the{" "}
        <Link href="/admin/invoices" className="underline">
          invoices page
        </Link>
        . The two are deliberately not summed because one amount is not in this database.
      </p>

      <p className="mt-3 text-xs text-muted-foreground">
        <Link href="/admin/usage" className="underline">
          Per-account revenue and upstream cost
        </Link>{" "}
        is on the usage page, computed from the ledger rather than from payment rows.
      </p>
    </AdminPage>
  );
}
