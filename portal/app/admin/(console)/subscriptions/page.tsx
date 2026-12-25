import type { Metadata } from "next";
import Link from "next/link";

import { AdminEmptyState, AdminHeader, AdminPage, AdminSection, AdminStat } from "@/components/admin/stat-card";
import { subStatusTone } from "@/components/admin/badge-tones";
import { SubscriptionLifecycle } from "@/components/admin/subscription-lifecycle";
import { ActivationCodeManager } from "@/components/admin/activation-code-manager";
import { listActivationCodes, activationCodePlans, activationCodeOrgOptions } from "@/lib/activation-codes/service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { currentStaffRole, staffAtLeast } from "@/lib/auth/authorize";
import { listSubscriptionLifecycle } from "@/lib/admin/lifecycle";
import { dateTime, rangeLabel } from "@/lib/dashboard/format";
import { getT } from "@/lib/i18n/server";
import { enumLabel } from "@/lib/i18n/enums";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.subscriptions.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/subscriptions — the lifecycle queue.
 *
 * ANSWERS TWO QUESTIONS NOTHING COULD ASK BEFORE: "what expires next" (so
 * renewals can be watched rather than discovered) and "what is already broken"
 * (so a `past_due` account is a row, not a customer complaint).
 *
 * Every row carries the lifecycle controls, because the reason an operator
 * opens this page is to ACT on one of them. Sending them to the account page
 * first would make the most common task two navigations.
 */
export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t, locale } = await getT();
  const sp = await searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };

  const status = one("status") ?? "";
  const pageSize = 50;

  const [rows, role, codes, codePlans, orgOptions] = await Promise.all([
    listSubscriptionLifecycle({
      status: status || undefined,
      pageSize,
    }),
    currentStaffRole(),
    listActivationCodes(),
    activationCodePlans(),
    activationCodeOrgOptions(),
  ]);

  const canAdmin = role !== null && staffAtLeast(role, "admin");
  const canOwner = role !== null && staffAtLeast(role, "owner");

  const pastDue = rows.rows.filter((r) => r.status === "past_due").length;
  const scheduled = rows.rows.filter((r) => r.cancelAtPeriodEnd).length;
  const removed = rows.rows.filter((r) => r.removedAt).length;

  const STATUSES = ["active", "trialing", "past_due", "unpaid", "paused", "canceled", "incomplete"];

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.subscriptions.title")}
        description={t("admin.subscriptions.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <AdminStat
          label={t("admin.subscriptions.shown")}
          value={rows.total}
          hint={t("admin.subscriptions.matchingFilter")}
        />
        <AdminStat
          label={t("admin.subscriptions.pastDue")}
          value={pastDue}
          hint={t("admin.subscriptions.pastDueHint")}
          tone={pastDue > 0 ? "warning" : "neutral"}
        />
        <AdminStat
          label={t("admin.subscriptions.scheduledEnd")}
          value={scheduled}
          hint={t("admin.subscriptions.scheduledEndHint")}
          tone={scheduled > 0 ? "warning" : "neutral"}
        />
      </dl>

      <form className="mt-6 flex flex-wrap items-center gap-2" method="get">
        <select
          name="status"
          defaultValue={status}
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
          aria-label={t("admin.subscriptions.colStatus")}
        >
          <option value="">{t("admin.subscriptions.anyStatus")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {enumLabel(s, t)}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" variant="outline">
          {t("admin.subscriptions.filter")}
        </Button>
        {status ? (
          <Link href="/admin/subscriptions" className="text-xs text-muted-foreground underline">
            {t("admin.subscriptions.clear")}
          </Link>
        ) : null}
        {removed > 0 ? (
          <span className="text-xs text-muted-foreground">
            {t("admin.subscriptions.removedOnPage", { count: String(removed) })}
          </span>
        ) : null}
      </form>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
        {rows.rows.length === 0 ? (
          <AdminEmptyState>
            {status
              ? t("admin.subscriptions.emptyFiltered")
              : t("admin.subscriptions.empty")}
          </AdminEmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{t("admin.subscriptions.colAccount")}</TableHead>
                <TableHead>{t("admin.subscriptions.colPlan")}</TableHead>
                <TableHead>{t("admin.subscriptions.colStatus")}</TableHead>
                <TableHead>{t("admin.subscriptions.colPeriod")}</TableHead>
                <TableHead className="pr-4">{t("admin.subscriptions.colManage")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="pl-4">
                    <Link href={`/admin/orgs/${s.organizationId}`} className="font-medium hover:underline">
                      {s.organizationName}
                    </Link>
                    <span className="block font-mono text-xs text-muted-foreground">{s.organizationSlug}</span>
                    {s.removedAt ? (
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {t("admin.subscriptions.removed", {
                          when: dateTime(s.removedAt, locale),
                        })}
                        {s.removalReason ? ` · ${s.removalReason}` : ""}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-sm">{s.planCode ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell>
                    <Badge variant={subStatusTone(s.status)}>{enumLabel(s.status, t)}</Badge>
                    {s.cancelAtPeriodEnd ? (
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {t("admin.subscriptions.cancelsAtEnd")}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {rangeLabel(s.currentPeriodStart, s.currentPeriodEnd, locale) ?? "—"}
                    {s.currentPeriodEnd ? (
                      <span className="mt-0.5 block">
                        {dateTime(s.currentPeriodEnd, locale)}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="pr-4">
                    <SubscriptionLifecycle
                      orgId={s.organizationId}
                      status={s.status}
                      cancelAtPeriodEnd={s.cancelAtPeriodEnd}
                      canAdmin={canAdmin}
                      canOwner={canOwner}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {!canAdmin ? (
        <p className="mt-4 text-xs text-muted-foreground">
          {t("admin.subscriptions.viewingOnly")}
        </p>
      ) : null}

      <div className="mt-10">
        <AdminSection
          title={t("admin.subscriptions.activationCodes")}
          description={t("admin.subscriptions.activationCodesDescription")}
        >
          <ActivationCodeManager
            codes={codes}
            plans={codePlans}
            organizations={orgOptions}
            canManage={canOwner}
          />
        </AdminSection>
      </div>
    </AdminPage>
  );
}
