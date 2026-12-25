import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CustomerRecoveryActions } from "@/components/admin/customer-recovery-actions";
import {
  AdminEmptyState,
  AdminHeader,
  AdminPage,
  AdminSection,
  AdminStat,
} from "@/components/admin/stat-card";
import { subStatusTone, orgStatusTone } from "@/components/admin/badge-tones";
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
import { customerDetail } from "@/lib/admin/customers";
import { compact, dateTime, usd } from "@/lib/dashboard/format";
import { getT } from "@/lib/i18n/server";
import { enumLabel } from "@/lib/i18n/enums";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.customer.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/customers/[id] — one human, every account they belong to.
 *
 * THIS IS THE PAGE THAT ANSWERS A SUPPORT EMAIL. The org drill-down answers
 * "what is happening to this account"; only this page answers "who is this
 * person and what do they own", which is the question that arrives first.
 *
 * READ-ONLY. Every action on their ACCOUNTS lives on the org drill-down, where
 * the audit row and the gateway push already are. The one exception is the two
 * recovery buttons, which act on the IDENTITY rather than the account — and
 * neither of them can set a password.
 */
export default async function AdminCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t, locale } = await getT();
  const { id } = await params;
  const detail = await customerDetail(id);
  if (!detail) notFound();

  const verified = Boolean(detail.emailVerifiedAt);
  const lockedOut = detail.lockedOut;

  return (
    <AdminPage>
      <AdminHeader
        title={detail.name ?? detail.email}
        description={detail.email}
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/admin/customers" />}>
            {t("admin.customer.allCustomers")}
          </Button>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {verified ? (
          <Badge variant="secondary">
            {t("admin.customer.verifiedAt", {
              when: detail.emailVerifiedAt ? dateTime(detail.emailVerifiedAt, locale) : "",
            })}
          </Badge>
        ) : (
          <Badge variant="outline">{t("admin.customer.unverifiedBadge")}</Badge>
        )}
        {lockedOut ? <Badge variant="destructive">{t("admin.customer.lockedOut")}</Badge> : null}
        {detail.isStaff ? <Badge variant="outline">{t("admin.customer.staffRow")}</Badge> : null}
        <span className="text-xs text-muted-foreground">
          {t("admin.customer.joined", { when: dateTime(detail.createdAt, locale) })}
        </span>
      </div>

      {!verified || lockedOut ? (
        <div className="mt-4 rounded-xl border border-border bg-card p-4">
          <p className="mb-3 text-xs text-muted-foreground">
            {lockedOut ? t("admin.customer.lockedOutNote") : t("admin.customer.unverifiedNote")}
          </p>
          <CustomerRecoveryActions email={detail.email} lockedOut={lockedOut} verified={verified} />
        </div>
      ) : null}

      <dl className="mt-6 grid gap-4 sm:grid-cols-4">
        <AdminStat
          label={t("admin.customer.orgs")}
          value={detail.totals.orgCount}
          hint={t("admin.customer.orgsHint")}
        />
        <AdminStat
          label={t("admin.customer.activeKeys")}
          value={detail.totals.activeKeys}
          hint={t("admin.customer.activeKeysHint")}
        />
        <AdminStat
          label={t("admin.customer.revenue30d")}
          value={usd(detail.totals.revenue30dUsd)}
          hint={t("admin.customer.revenue30dHint")}
        />
        <AdminStat
          label={t("admin.customer.activations")}
          value={detail.totals.paymentCount}
          hint={t("admin.customer.activationsHint")}
        />
      </dl>

      <div className="mt-8 grid gap-8">
        <AdminSection
          title={t("admin.customer.orgsTitle")}
          description={t("admin.customer.orgsDescription")}
        >
          {detail.orgs.length === 0 ? (
            <AdminEmptyState>
              {t("admin.customer.noOrgs")}
            </AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.customer.colAccount")}</TableHead>
                    <TableHead>{t("admin.customer.colRole")}</TableHead>
                    <TableHead>{t("admin.customer.colPlan")}</TableHead>
                    <TableHead>{t("admin.customer.colStatus")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.customer.colOpen")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.orgs.map((o) => (
                    <TableRow key={o.orgId}>
                      <TableCell className="pl-4">
                        <Link href={`/admin/orgs/${o.orgId}`} className="font-medium hover:underline">
                          {o.name}
                        </Link>
                        <span className="block font-mono text-xs text-muted-foreground">{o.slug}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{enumLabel(o.role, t)}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {o.planCode ?? (
                          <span className="text-muted-foreground">{t("admin.customers.noPlan")}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={orgStatusTone(o.status)}>{enumLabel(o.status, t)}</Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Link href={`/admin/orgs/${o.orgId}`} className="text-sm underline">
                          {t("admin.customer.colOpen")}
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>

        <div className="grid gap-8 lg:grid-cols-2">
          <AdminSection
            title={t("admin.customer.consoleAccess")}
            description={t("admin.customer.consoleAccessDescription")}
          >
            {detail.staff ? (
              <div className="rounded-xl border border-border bg-card p-4 text-sm">
                <p className="font-medium">
                  {detail.staff.username ?? t("admin.customer.noUsername")}
                  {detail.staff.revokedAt ? (
                    <Badge variant="destructive" className="ml-2">
                      {t("admin.customer.revoked")}
                    </Badge>
                  ) : null}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("admin.customer.roleManage", { role: detail.staff.role })}{" "}
                  <Link href="/admin/staff" className="underline">
                    {t("admin.customer.staffLink")}
                  </Link>
                </p>
              </div>
            ) : (
              <AdminEmptyState>{t("admin.customer.notStaff")}</AdminEmptyState>
            )}
          </AdminSection>

          <AdminSection
            title={t("admin.customer.loginState")}
            description={t("admin.customer.loginStateDescription")}
          >
            {detail.throttle ? (
              <div className="rounded-xl border border-border bg-card p-4 text-sm">
                <p>
                  {t(
                    detail.throttle.failures === 1
                      ? "admin.customer.failuresOne"
                      : "admin.customer.failuresMany",
                    { count: String(detail.throttle.failures) },
                  )}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {detail.throttle.lockedUntil
                    ? t("admin.customer.lockedUntil", {
                        when: dateTime(detail.throttle.lockedUntil, locale),
                      })
                    : t("admin.customer.notLocked")}
                </p>
              </div>
            ) : (
              <AdminEmptyState>{t("admin.customer.noFailedSignIns")}</AdminEmptyState>
            )}
          </AdminSection>
        </div>

        <AdminSection
          title={t("admin.customer.recentHistory")}
          description={t("admin.customer.recentHistoryDescription")}
        >
          {detail.recentAudit.length === 0 ? (
            <AdminEmptyState>{t("admin.customer.noHistory")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.customer.colAction")}</TableHead>
                    <TableHead>{t("admin.customer.colAccount")}</TableHead>
                    <TableHead className="pr-4">{t("admin.customer.colWhen")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.recentAudit.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="pl-4 font-mono text-xs">{a.action}</TableCell>
                      <TableCell className="text-xs">
                        {a.organizationId ? (
                          <Link href={`/admin/orgs/${a.organizationId}`} className="underline">
                            {t("admin.audit.openOrg")}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-xs text-muted-foreground">
                        {dateTime(a.createdAt, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>
      </div>
    </AdminPage>
  );
}
