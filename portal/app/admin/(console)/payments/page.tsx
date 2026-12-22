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
 * /admin/payments — subscription activations recorded by staff.
 *
 * Every paid plan is arranged over WhatsApp and activated by hand, so there
 * is no live payment processor or webhook. This page shows the activation
 * records and the invoices issued for them, plus any historical unprocessed
 * webhook events kept for reference.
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
        description="Plan activations across all accounts, the invoice issued for each, and any historical webhook events that never completed."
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
          value="WhatsApp"
          hint="Manual activation — no self-serve checkout"
        />
      </dl>

      {failed.length > 0 ? (
        <div className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <h2 className="text-sm font-medium">Historical webhooks that never completed</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            These arrived from a retired payment provider and were never processed. They are
            shown for history only; no webhook rail is active now.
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
          <AdminEmptyState>No plan activations have been recorded yet.</AdminEmptyState>
        ) : (
          <PaymentHistoryTable rows={activations} invoices={invoices} />
        )}
      </div>

      <p className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">Payment is arranged over WhatsApp.</strong>{" "}
        Plans are activated by staff after the conversation, so no card charge is stored here.
        The invoice issued for each activation is linked in the table above and listed on the{" "}
        <Link href="/admin/invoices" className="underline">
          invoices page
        </Link>
        .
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
