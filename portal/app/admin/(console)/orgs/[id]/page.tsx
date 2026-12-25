import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AdminEmptyState,
  AdminHeader,
  AdminPage,
  AdminSection,
  AdminStat,
} from "@/components/admin/stat-card";
import { AccountNotes } from "@/components/admin/account-notes";
import { KeyRevoke } from "@/components/admin/key-revoke";
import { AdminOrgs } from "@/components/admin/admin-orgs";
import { SubscriptionLifecycle } from "@/components/admin/subscription-lifecycle";
import { amountTone, paymentTone, subStatusTone } from "@/components/admin/badge-tones";
import { adminOrgDetail } from "@/lib/admin/orgs";
import { listPlansAdmin } from "@/lib/admin/plans";
import { currentStaffRole, staffAtLeast } from "@/lib/auth/authorize";
import { dateTime, formatCredit, relativeTime, usd } from "@/lib/dashboard/format";
import { formatMillimes, formatDateFr, tunisDateIso } from "@/lib/invoices/format";
import { barcodeTokenFor, invoiceVerifySecret } from "@/lib/invoices/verify";
import { getT } from "@/lib/i18n/server";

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
import { enumLabel } from "@/lib/i18n/enums";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("admin.org.metaTitle") };
}
export const dynamic = "force-dynamic";

/**
 * /admin/orgs/[id] — the operator's drill-down.
 *
 * This is the page the console was missing: everything about ONE account
 * in one place, which is what an operator actually needs when a customer
 * says "your numbers are wrong". Previously the console could list
 * accounts and change their status, but there was nowhere to LOOK — no
 * keys, no payments, no credits, no history.
 *
 * The money column is per-period and the upstream column sits beside it
 * on purpose. An operator looking at a suspicious invoice needs to see
 * the margin under it, because "we billed you $200" and "that cost us
 * $77" together are an answer, while the first alone is an accusation.
 *
 * `<AdminOrgs>` is reused here rather than reimplemented: the suspend /
 * reactivate / retry / credit actions are identical on the roster and on
 * the detail page, and two copies of money-moving UI is two copies to
 * keep correct.
 */
export default async function AdminOrgPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t, locale } = await getT();
  const { id } = await params;
  const [detail, plans, role] = await Promise.all([
    adminOrgDetail(id),
    listPlansAdmin(),
    currentStaffRole(),
  ]);
  if (!detail) notFound();

  const { org, members, keys, subscriptions, credits, payments, invoices, recentAudit, notes, devices, removal } =
    detail;
  const invoiceSecret = invoiceVerifySecret();
  const canManage = role !== null && staffAtLeast(role, "admin");
  const canOwner = role !== null && staffAtLeast(role, "owner");
  // The row the lifecycle controls act on: the same one the entitlement sync
  // would pick (live first, then newest), so the buttons and the gateway
  // cannot disagree about "the subscription".
  const currentSub = subscriptions[0] ?? null;
  const marginPct =
    org.periodCostUsd > 0
      ? ((org.periodCostUsd - org.periodCostUpstreamUsd) / org.periodCostUsd) * 100
      : null;
  const overCap = org.hardCapCents !== null && org.periodCostUsd * 100 > org.hardCapCents;

  return (
    <AdminPage>
      <AdminHeader
        title={org.name}
        description={t("admin.org.created", {
          slug: org.slug,
          when: dateTime(org.createdAt, locale),
        })}
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/admin/orgs" />}>
            {t("admin.org.allAccounts")}
          </Button>
        }
      />

      {/* ── Money ───────────────────────────────────────────────────── */}
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStat
          label={t("admin.org.periodRevenue")}
          value={usd(org.periodCostUsd)}
          hint={
            org.hardCapCents === null
              ? t("admin.org.noHardCap")
              : t("admin.org.cap", { amount: usd(org.hardCapCents / 100) })
          }
          tone={overCap ? "danger" : "neutral"}
        />
        <AdminStat
          label={t("admin.org.upstreamCost")}
          value={usd(org.periodCostUpstreamUsd)}
          hint={t("admin.org.upstreamCostHint")}
        />
        <AdminStat
          label={t("admin.org.margin")}
          value={marginPct === null ? null : `${marginPct.toFixed(1)}%`}
          hint={
            marginPct === null
              ? t("admin.org.noMeteredRevenue")
              : t("admin.org.gross", {
                  amount: usd(org.periodCostUsd - org.periodCostUpstreamUsd),
                })
          }
          tone={marginPct === null ? "neutral" : marginPct > 0 ? "positive" : "danger"}
        />
        <AdminStat
          label={t("admin.org.activeKeys")}
          value={org.keyCount}
          hint={t("admin.org.planSub", {
            plan: org.planCode ?? t("admin.org.noPlan"),
            status: org.subStatus ?? t("admin.org.noSubscription"),
          })}
        />
      </dl>

      {/* ── Actions ─────────────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection
          title={t("admin.org.actions")}
          description={t("admin.org.actionsDescription")}
        >
          <AdminOrgs orgs={[org]} canManage={canManage} plans={plans} showDetail={false} />

          {currentSub ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-xs text-muted-foreground">
                {t("admin.org.subscriptionLine", {
                  plan: currentSub.planCode ?? t("admin.org.noPlan"),
                  status: currentSub.status,
                })}
                {currentSub.currentPeriodEnd
                  ? ` · ${t("admin.org.ends", {
                      when: dateTime(currentSub.currentPeriodEnd, locale),
                    })}`
                  : ""}
              </p>
              <SubscriptionLifecycle
                orgId={org.id}
                status={currentSub.status}
                cancelAtPeriodEnd={currentSub.cancelAtPeriodEnd}
                canAdmin={canManage}
                canOwner={canOwner}
              />
              {removal ? (
                <p className="mt-2 rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">
                  {t("admin.org.removedBy", { when: dateTime(removal.at, locale) })}
                  {removal.reason
                    ? t("admin.org.removedReason", { reason: removal.reason })
                    : ""}
                  {t("admin.org.removedKept")}
                </p>
              ) : null}
            </div>
          ) : null}
        </AdminSection>
      </div>

      {/* ── Keys ────────────────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection title={t("admin.org.keys")} description={t("admin.org.keysDescription")}>
          {keys.length === 0 ? (
            <AdminEmptyState>{t("admin.org.noKeys")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.org.colName")}</TableHead>
                    <TableHead>{t("admin.org.colPrefix")}</TableHead>
                    <TableHead>{t("admin.org.colKind")}</TableHead>
                    <TableHead>{t("admin.org.colLastUsed")}</TableHead>
                    <TableHead>{t("admin.org.colCreated")}</TableHead>
                    <TableHead>{t("admin.org.colState")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.org.colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {keys.map((k) => (
                    <TableRow key={k.id}>
                      <TableCell className="pl-4 font-medium">{k.name}</TableCell>
                      <TableCell className="font-mono text-xs">{k.keyPrefix}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{k.kind}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {k.lastUsedAt
                          ? relativeTime(k.lastUsedAt, locale)
                          : t("admin.org.never")}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {dateTime(k.createdAt, locale)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={k.revokedAt ? "destructive" : "default"}>
                          {k.revokedAt ? t("admin.org.revoked") : t("admin.org.active")}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <KeyRevoke
                          orgId={org.id}
                          keyId={k.id}
                          keyName={k.name}
                          keyPrefix={k.keyPrefix}
                          disabled={canManage === false || k.revokedAt !== null}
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

      {/* ── Members + subscriptions ─────────────────────────────────── */}
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <AdminSection title={t("admin.org.members")}>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">{t("admin.org.colMember")}</TableHead>
                  <TableHead className="pr-4">{t("admin.org.colRole")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => (
                  <TableRow key={m.userId}>
                    <TableCell className="pl-4">
                      <Link href={`/admin/customers/${m.userId}`} className="font-medium hover:underline">
                        {m.name ?? m.email}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{m.email}</span>
                      {!m.emailVerifiedAt ? (
                        <Badge variant="outline" className="mt-1 text-[10px]">
                          {t("admin.org.unverified")}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="pr-4">
                      <Badge variant="secondary">{enumLabel(m.role, t)}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </AdminSection>

        <AdminSection title={t("admin.org.subscriptions")}>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">{t("admin.org.colPlan")}</TableHead>
                  <TableHead>{t("admin.org.colStatus")}</TableHead>
                  <TableHead>{t("admin.org.colPeriod")}</TableHead>
                  <TableHead className="pr-4">{t("admin.org.colEnds")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="pl-4">
                      <Badge variant="secondary">{s.planCode ?? "—"}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={subStatusTone(s.status)}>{enumLabel(s.status, t)}</Badge>
                      {s.cancelAtPeriodEnd ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {t("admin.org.cancelsAtPeriodEnd")}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {s.currentPeriodStart ? dateTime(s.currentPeriodStart, locale) : "—"}
                    </TableCell>
                    <TableCell className="pr-4 text-xs text-muted-foreground">
                      {s.currentPeriodEnd ? dateTime(s.currentPeriodEnd, locale) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </AdminSection>
      </div>

      {/* ── Operator notes ──────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection
          title={t("admin.org.notes")}
          description={t("admin.org.notesDescription")}
        >
          <AccountNotes
            orgId={org.id}
            notes={notes.map((n) => ({
              id: n.id,
              authorUsername: n.authorUsername,
              body: n.body,
              kind: n.kind,
              pinned: n.pinned,
              createdAt: n.createdAt,
            }))}
            canWrite={role !== null && staffAtLeast(role, "support")}
          />
        </AdminSection>
      </div>

      {/* ── Desktop sign-ins ────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection
          title={t("admin.org.devices")}
          description={t("admin.org.devicesDescription")}
        >
          {devices.length === 0 ? (
            <AdminEmptyState>{t("admin.org.noDevices")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.org.colMachine")}</TableHead>
                    <TableHead>{t("admin.org.colPerson")}</TableHead>
                    <TableHead>{t("admin.org.colCode")}</TableHead>
                    <TableHead>{t("admin.org.colState")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.org.colCreated")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {devices.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="pl-4 font-medium">
                        {d.deviceName ?? t("admin.org.unnamed")}
                      </TableCell>
                      <TableCell className="text-xs">
                        {d.userEmail ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{d.userCode}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            d.status === "consumed"
                              ? "default"
                              : d.status === "revoked" || d.status === "expired"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {enumLabel(d.status, t)}
                        </Badge>
                        {d.keyRevoked ? (
                          <span className="mt-1 block text-[10px] text-muted-foreground">
                            {t("admin.org.keyRevoked")}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="pr-4 text-right text-xs text-muted-foreground">
                        {dateTime(d.createdAt, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>
      </div>

      {/* ── Credits ─────────────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection
          title={t("admin.org.credits")}
          description={t("admin.org.creditsDescription")}
        >
          {credits.length === 0 ? (
            <AdminEmptyState>{t("admin.org.noCredits")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.org.colAmount")}</TableHead>
                    <TableHead>{t("admin.org.colReason")}</TableHead>
                    <TableHead>{t("admin.org.colRecordedBy")}</TableHead>
                    <TableHead className="pr-4">{t("admin.org.colWhen")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {credits.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell
                        className={`pl-4 font-medium tabular-nums ${amountTone(c.amountCents)}`}
                      >
                        {c.amountCents < 0 ? "−" : "+"}
                        {formatCredit(c.amountCents, c.currency)}
                      </TableCell>
                      <TableCell className="max-w-md text-sm">{c.reason}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {c.createdBy}
                      </TableCell>
                      <TableCell className="pr-4 text-xs text-muted-foreground">
                        {dateTime(c.createdAt, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>
      </div>

      {/* ── Payments ────────────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection
          title={t("admin.org.activations")}
          description={t("admin.org.activationsDescription")}
        >
          {payments.length === 0 ? (
            <AdminEmptyState>{t("admin.org.noActivations")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.org.colPlan")}</TableHead>
                    <TableHead>{t("admin.org.colRail")}</TableHead>
                    <TableHead>{t("admin.org.colStatus")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.org.colActivated")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="pl-4 text-xs">{p.planCode ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{p.rail}</TableCell>
                      <TableCell>
                        <Badge variant={paymentTone(p.status)}>{enumLabel(p.status, t)}</Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right text-xs text-muted-foreground">
                        {dateTime(p.activatedAt, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>
      </div>

      {/* ── Invoices ───────────────────────────────────────────────── */}
      <div className="mt-8" id="invoices">
        <AdminSection
          title={t("admin.org.invoices")}
          description={t("admin.org.invoicesDescription")}
          action={
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/admin/invoices" />}>
              {t("admin.org.allInvoices")}
            </Button>
          }
        >
          {invoices.length === 0 ? (
            <AdminEmptyState>{t("admin.org.noInvoices")}</AdminEmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t("admin.org.colNumber")}</TableHead>
                    <TableHead>{t("admin.org.colIssued")}</TableHead>
                    <TableHead className="text-right">{t("admin.org.colTotal")}</TableHead>
                    <TableHead>{t("admin.org.colPdf")}</TableHead>
                    <TableHead className="pr-4 text-right">{t("admin.org.colVerify")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((invoice) => {
                    const code = invoiceSecret
                      ? barcodeTokenFor(invoiceSecret, {
                          id: invoice.id,
                          number: invoice.number,
                          totalMillimes: invoice.totalMillimes,
                          issuedOn: tunisDateIso(invoice.issuedAt),
                        })
                      : null;
                    return (
                      <TableRow key={invoice.id}>
                        <TableCell className="pl-4 font-mono text-xs">{invoice.number}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateFr(invoice.issuedAt)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatMillimes(invoice.totalMillimes)}
                        </TableCell>
                        <TableCell>
                          {invoice.hasPdf ? (
                            <a
                              href={`/api/admin/invoices/${invoice.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium underline underline-offset-4"
                            >
                              {t("admin.org.open")}
                            </a>
                          ) : (
                            <Badge variant="outline">{t("admin.org.pending")}</Badge>
                          )}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            nativeButton={false}
                            render={
                              <Link
                                href={
                                  code
                                    ? `/admin/invoices/verify?code=${encodeURIComponent(code)}`
                                    : `/admin/invoices/verify?n=${encodeURIComponent(invoice.number)}`
                                }
                              />
                            }
                          >
                            {t("admin.org.verify")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </AdminSection>
      </div>

      {/* ── Audit ──────────────────────────────────────────────────── */}
      <div className="mt-8">
        <AdminSection
          title={t("admin.org.recentHistory")}
          description={t("admin.org.recentHistoryDescription")}
          action={
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/admin/audit?organization=${org.id}`} />}>
              {t("admin.org.fullAudit")}
            </Button>
          }
        >
          {recentAudit.length === 0 ? (
            <AdminEmptyState>{t("admin.org.noHistory")}</AdminEmptyState>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {recentAudit.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                  <span className="font-mono text-xs">{a.action}</span>
                  <span className="text-xs text-muted-foreground">
                    {a.actorType === "user" ? t("admin.org.staffActor") : enumLabel(a.actorType, t)} ·{" "}
                    {dateTime(a.createdAt, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminSection>
      </div>
    </AdminPage>
  );
}