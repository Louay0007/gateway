import type { Metadata } from "next";

import {
  AdminEmptyState,
  AdminHeader,
  AdminPage,
  AdminSection,
  AdminStat,
} from "@/components/admin/stat-card";
import { jobHealth, ledgerFreshness, standingAlerts } from "@/lib/admin/ops";
import { dateTime, relativeTime } from "@/lib/dashboard/format";
import { getT } from "@/lib/i18n/server";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.ops.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/ops — is the system telling the truth?
 *
 * Three things, because together they answer one question: can I trust
 * the numbers on the other screens?
 *
 *   LEDGER FRESHNESS — usage is collected on a schedule, not streamed.
 *     When `collect_usage` dies nothing raises; the ledger just stops
 *     growing and the first sign is a customer saying their invoice looks
 *     wrong. Checking the collector BEFORE arguing with a customer about
 *     an amount is the difference between fixing a bug and apologising
 *     for one.
 *
 *   JOB HEALTH — the same failure seen from the cause rather than the
 *     symptom. `stale` is a loose threshold on purpose: the runner is
 *     invoked by `make jobs` on a human schedule as well as by the timer,
 *     so a missed interval often just means nobody has run it yet.
 *
 *   ALERTS — `system_alerts` is a STATE table, not a log. A cleared
 *     anomaly deletes its row, so an empty list means "nothing standing"
 *     rather than "nothing has ever happened".
 */
export default async function AdminOpsPage() {
  const { t, locale } = await getT();
  const [jobs, alerts, freshness] = await Promise.all([
    jobHealth(),
    standingAlerts(),
    ledgerFreshness(),
  ]);

  const stale = jobs.filter((j) => j.stale || j.locked);

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.ops.title")}
        description={t("admin.ops.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStat
          label={t("admin.ops.ledgerFreshness")}
          value={
            freshness.newestUsageAt === null
              ? null
              : relativeTime(freshness.newestUsageAt, locale)
          }
          hint={
            freshness.newestUsageAt === null
              ? t("admin.ops.noUsageYet")
              : t("admin.ops.newestRow", { when: dateTime(freshness.newestUsageAt, locale) })
          }
          tone={freshness.fresh ? "positive" : "danger"}
        />
        <AdminStat
          label={t("admin.ops.jobsAttention")}
          value={stale.length}
          hint={
            stale.length === 0
              ? t("admin.ops.allCurrent")
              : `${stale.slice(0, 2).map((j) => j.name).join(", ")}${
                  stale.length > 2
                    ? ` ${t("admin.ops.more", { count: String(stale.length - 2) })}`
                    : ""
                }`
          }
          tone={stale.length === 0 ? "positive" : "warning"}
        />
        <AdminStat
          label={t("admin.ops.moneyRisk")}
          value={alerts.filter((a) => a.kind === "anomaly").length}
          hint={t("admin.ops.moneyRiskHint")}
          tone={alerts.some((a) => a.kind === "anomaly") ? "danger" : "positive"}
        />
        <AdminStat
          label={t("admin.ops.opsAlerts")}
          value={alerts.filter((a) => a.kind === "ops").length}
          hint={t("admin.ops.opsAlertsHint")}
          tone={alerts.some((a) => a.kind === "ops") ? "warning" : "positive"}
        />
      </dl>

      <div className="mt-8">
        <AdminSection
          title={t("admin.ops.jobsTitle")}
          description={t("admin.ops.jobsDescription")}
        >
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">{t("admin.ops.colJob")}</TableHead>
                  <TableHead>{t("admin.ops.colState")}</TableHead>
                  <TableHead>{t("admin.ops.colLastRun")}</TableHead>
                  <TableHead>{t("admin.ops.colAttempts")}</TableHead>
                  <TableHead className="pr-4">{t("admin.ops.colLastError")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((j) => (
                  <TableRow key={j.name}>
                    <TableCell className="pl-4 font-mono text-xs">{j.name}</TableCell>
                    <TableCell>
                      {j.locked && !j.stale ? (
                        <Badge variant="default">{t("admin.ops.running")}</Badge>
                      ) : j.stale ? (
                        <Badge variant="outline">{t("admin.ops.stale")}</Badge>
                      ) : (
                        <Badge variant="secondary">{t("admin.ops.ok")}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {j.lastRunAt ? (
                        <>
                          {relativeTime(j.lastRunAt, locale)}
                          <span className="block">{dateTime(j.lastRunAt, locale)}</span>
                        </>
                      ) : (
                        t("admin.ops.never")
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">{j.attempts}</TableCell>
                    <TableCell className="pr-4 max-w-md">
                      {j.lastError ? (
                        <p className="truncate font-mono text-xs text-destructive" title={j.lastError}>
                          {j.lastError}
                        </p>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </AdminSection>
      </div>

      <div className="mt-8">
        <AdminSection
          title={t("admin.ops.alertsTitle")}
          description={t("admin.ops.alertsDescription")}
        >
          {alerts.length === 0 ? (
            <AdminEmptyState>
              {t("admin.ops.noAlerts")}
            </AdminEmptyState>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {alerts.map((a) => (
                <li key={a.name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs">{a.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{a.lastState}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={a.kind === "anomaly" ? "destructive" : "secondary"}>
                      {a.kind}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {a.lastSentAt
                        ? relativeTime(a.lastSentAt, locale)
                        : t("admin.ops.notMailed")}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AdminSection>
      </div>
    </AdminPage>
  );
}