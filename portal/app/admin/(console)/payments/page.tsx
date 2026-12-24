import type { Metadata } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { AdminEmptyState, AdminHeader, AdminPage, AdminStat } from "@/components/admin/stat-card";
import { PaymentHistoryTable } from "@/components/admin/payment-history-table";
import { listFailedEvents } from "@/lib/admin/payments";
import { listCardPaymentHistory } from "@/lib/admin/payments";
import { adminInvoicesForPayments, listInvoicesForAdmin } from "@/lib/invoices/data";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.payments.metaTitle") };
}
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
  const { t } = await getT();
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
        title={t("admin.payments.title")}
        description={t("admin.payments.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <AdminStat
          label={t("admin.payments.activations")}
          value={activations.length}
          hint={t("admin.payments.activationsHint")}
        />
        <AdminStat
          label={t("admin.payments.failedWebhooks")}
          value={failed.length}
          hint={
            failed.length > 0
              ? t("admin.payments.failedHint")
              : t("admin.payments.nothingStuck")
          }
          tone={failed.length > 0 ? "danger" : "neutral"}
        />
        <AdminStat
          label={t("admin.payments.rail")}
          value={t("admin.payments.railValue")}
          hint={t("admin.payments.railHint")}
        />
      </dl>

      {failed.length > 0 ? (
        <div className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <h2 className="text-sm font-medium">{t("admin.payments.historicalTitle")}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("admin.payments.historicalBody")}
          </p>
          <ul className="mt-3 grid gap-2">
            {failed.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-2 text-xs">
                <Badge variant="outline">{e.provider}</Badge>
                <span className="font-mono">{e.id}</span>
                <span className="text-muted-foreground">
                  {t(
                    e.attempts === 1
                      ? "admin.payments.attemptsOne"
                      : "admin.payments.attemptsMany",
                    { count: String(e.attempts) },
                  )}{" "}
                  · {t("admin.payments.ageHours", { hours: String(e.ageHours) })}
                  {e.lastError ? ` · ${e.lastError}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6">
        {activations.length === 0 ? (
          <AdminEmptyState>{t("admin.payments.noActivations")}</AdminEmptyState>
        ) : (
          <PaymentHistoryTable rows={activations} invoices={invoices} />
        )}
      </div>

      <p className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">{t("admin.payments.whatsappStrong")}</strong>{" "}
        {t("admin.payments.whatsappBody")}{" "}
        <Link href="/admin/invoices" className="underline">
          {t("admin.payments.invoicesPage")}
        </Link>
        .
      </p>

      <p className="mt-3 text-xs text-muted-foreground">
        <Link href="/admin/usage" className="underline">
          {t("admin.payments.usageLink")}
        </Link>{" "}
        {t("admin.payments.usageBody")}
      </p>
    </AdminPage>
  );
}
