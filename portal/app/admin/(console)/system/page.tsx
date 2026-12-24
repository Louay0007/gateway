import type { Metadata } from "next";
import Link from "next/link";

import { RecoveryActions } from "@/components/admin/recovery-actions";
import { AdminEmptyState, AdminHeader, AdminPage, AdminSection, AdminStat } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listLockedIdentities, listUnverifiedCustomers } from "@/lib/admin/system";
import { dateTime } from "@/lib/dashboard/format";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.system.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/system — the two states a customer cannot get out of themselves.
 *
 *   LOCKED OUT. `auth_login_attempts` throttles an identity after repeated
 *   failed sign-ins, with backoff up to an hour. A paying customer who
 *   fat-fingered their password six times waited on a timer while on the phone,
 *   because no operator could clear it.
 *
 *   UNVERIFIED. `email_verified_at` gates checkout and key creation. When the
 *   confirmation mail lands in spam, the customer cannot pay and cannot see
 *   why — the paywall has no message attached to it.
 *
 * Neither action is a password reset, and that is the invariant: staff act ON
 * an account, never AS the person.
 */
export default async function AdminSystemPage() {
  const { t, locale } = await getT();
  const [lockouts, unverified] = await Promise.all([
    listLockedIdentities(),
    listUnverifiedCustomers(),
  ]);

  return (
    <AdminPage>
      <AdminHeader
        title={t("admin.system.title")}
        description={t("admin.system.description")}
      />

      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        <AdminStat
          label={t("admin.system.lockedOut")}
          value={lockouts.length}
          hint={t("admin.system.lockedOutHint")}
          tone={lockouts.length > 0 ? "danger" : "neutral"}
        />
        <AdminStat
          label={t("admin.system.unverified")}
          value={unverified.length}
          hint={t("admin.system.unverifiedHint")}
          tone={unverified.length > 0 ? "warning" : "neutral"}
        />
      </dl>

      <div className="mt-8 grid gap-8">
        <AdminSection
          title={t("admin.system.lockedLogins")}
          description={t("admin.system.lockedLoginsDescription")}
        >
          {lockouts.length === 0 ? (
            <AdminEmptyState>{t("admin.system.nobodyThrottled")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.system.colIdentity")}</TableHead>
                    <TableHead className="text-right">{t("admin.system.colFailures")}</TableHead>
                    <TableHead>{t("admin.system.colLockedFor")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.system.colAction")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lockouts.map((l) => (
                    <TableRow key={l.bucket}>
                      <TableCell className="pl-4 font-medium">{l.identity}</TableCell>
                      <TableCell className="text-right tabular-nums">{l.failures}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <Badge variant="destructive" className="mr-2">
                          {t("admin.system.minLeft", {
                            minutes: String(Math.ceil(l.lockedForSeconds / 60)),
                          })}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <RecoveryActions
                          kind="unlock"
                          email={l.identity}
                          label={t("admin.system.unlock")}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>

        <AdminSection
          title={t("admin.system.unverifiedAccounts")}
          description={t("admin.system.unverifiedDescription")}
        >
          {unverified.length === 0 ? (
            <AdminEmptyState>{t("admin.system.allVerified")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.system.colPerson")}</TableHead>
                    <TableHead>{t("admin.system.colAccount")}</TableHead>
                    <TableHead>{t("admin.system.colJoined")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.system.colAction")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unverified.map((u) => (
                    <TableRow key={u.userId}>
                      <TableCell className="pl-4">
                        <Link href={`/admin/customers/${u.userId}`} className="font-medium hover:underline">
                          {u.name ?? u.email}
                        </Link>
                        <span className="block text-xs text-muted-foreground">{u.email}</span>
                      </TableCell>
                      <TableCell className="text-sm">
                        {u.orgId ? (
                          <Link href={`/admin/orgs/${u.orgId}`} className="underline">
                            {u.orgName}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">{t("admin.system.none")}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {dateTime(u.createdAt, locale)}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <RecoveryActions
                          kind="verification"
                          email={u.email}
                          label={t("admin.system.resendVerification")}
                        />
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
