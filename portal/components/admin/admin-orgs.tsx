"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Crown, MoreHorizontal, RefreshCw, Undo2, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usd } from "@/lib/dashboard/format";
import { toast } from "sonner";
import { useT } from "@/lib/i18n/client";

import { GrantPlanDialog } from "@/components/admin/grant-plan-dialog";
import { entitlementTone, orgStatusTone } from "@/components/admin/badge-tones";

/**
 * The row shape, taken from the service that produces it.
 *
 * `import type` is erased at compile time, so this client component does
 * NOT pull `lib/admin/orgs.ts` — and therefore `db` — into the browser
 * bundle. Declaring the fields here instead would let the two drift, and
 * a drift between what the roster renders and what the drill-down holds
 * is exactly the class of bug this codebase keeps paying for.
 */
import type { AdminOrgRow } from "@/lib/admin/orgs";
import type { PlanAdminRow } from "@/lib/admin/plans";
import { enumLabel } from "@/lib/i18n/enums";

export type AdminOrgItem = AdminOrgRow;

/**
 * AdminOrgs — the operations console.
 *
 * Four manual powers, each routed to the endpoint that wraps the service
 * function, then a full server refresh: suspension, reactivation, the
 * entitlement retry, and a manual plan grant. All of them change state the
 * page cannot safely guess (the gateway's answer, the new entitlement
 * status, the period the server computed), so the row is re-read rather
 * than patched locally.
 *
 * `canManage` gates suspend/reactivate/credit to staff `admin`; the routes
 * enforce it regardless (hiding is courtesy, the route is the authority).
 * Retry stays open to support — it is idempotent and changes nothing a
 * customer did not ask for.
 *
 * ONE COMPONENT, TWO SHAPES. The roster renders the table; the drill-down
 * passes `showDetail={false}` and gets the bare action row. That reuse is
 * deliberate and was previously half-implemented: `/admin/orgs` hand-rolled
 * its own copy of this table, so every row action here (retry, suspend,
 * credit) was unreachable from the roster — an operator had to open each
 * account individually to act on it. The page now renders this component,
 * which is why the row actions are a menu: five buttons per row did not
 * fit, and the table is shared, so the fix has to be in one place.
 */
export function AdminOrgs({
  orgs,
  canManage,
  plans = [],
  showDetail = true,
  emptyMessage,
}: {
  orgs: AdminOrgItem[];
  canManage: boolean;
  /**
   * Catalog plans for the grant dialog. Passed in rather than fetched so
   * the picker is correct on first paint — a client fetch would show an
   * empty select for a beat on every page that renders actions.
   */
  plans?: PlanAdminRow[];
  /**
   * The drill-down reuses this component for its ACTIONS section only, so
   * it renders a bare action row instead of a one-line table — the keys,
   * members and payments next to it are already on that page.
   */
  showDetail?: boolean;
  /**
   * "No organizations yet" is wrong on a filtered roster: there may be
   * hundreds of accounts and none matching the filter, and telling an
   * operator the database is empty when they mistyped a search sends them
   * to the wrong conclusion.
   */
  emptyMessage?: string;
}) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [creditTarget, setCreditTarget] = React.useState<AdminOrgItem | null>(null);
  const [grantTarget, setGrantTarget] = React.useState<AdminOrgItem | null>(null);
  const canGrant = canManage && plans.length > 0;

  async function act(orgId: string, kind: "suspend" | "reactivate" | "sync") {
    setBusy(`${orgId}:${kind}`);
    try {
      const res = await fetch(`/api/admin/orgs/${orgId}/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = (await res.json().catch(() => null)) as
        | {
            error?: { message?: string };
            alreadyApplied?: boolean;
            syncOk?: boolean | null;
            syncError?: string | null;
          }
        | null;

      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.orgsTable.actionFailed"));
        return;
      }

      // `no subscription` is not a failure. A brand-new account has no
      // plan to push, and the sync has already cut anything stale — the
      // service says so in `syncError`. Reporting it as a gateway problem
      // sends an operator chasing an outage that does not exist.
      const noSubscription = data?.syncError === "no subscription";
      const syncFailed = data?.syncOk === false && !noSubscription;

      if (kind === "suspend") {
        toast.success(
          data?.alreadyApplied
            ? t("admin.orgsTable.alreadySuspended")
            : syncFailed
              ? t("admin.orgsTable.suspendedPushFailed")
              : noSubscription
                ? t("admin.orgsTable.suspendedNoSub")
                : t("admin.orgsTable.suspendedCut"),
        );
      } else if (kind === "reactivate") {
        toast.success(
          syncFailed
            ? t("admin.orgsTable.reactivatedPushFailed")
            : data?.alreadyApplied
              ? t("admin.orgsTable.alreadyActive")
              : noSubscription
                ? t("admin.orgsTable.reactivatedNoSub")
                : t("admin.orgsTable.reactivatedLimits"),
        );
      } else {
        toast.success(
          noSubscription
            ? t("admin.orgsTable.nothingToSync")
            : syncFailed
              ? t("admin.orgsTable.syncStillFailing")
              : t("admin.orgsTable.entitlementsPushed"),
        );
      }
      router.refresh();
    } catch {
      toast.error(t("admin.orgsTable.networkFailed"));
    } finally {
      setBusy(null);
    }
  }

  if (orgs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
        <p className="text-sm text-muted-foreground">
          {emptyMessage ?? t("admin.orgsTable.empty")}
        </p>
      </div>
    );
  }

  // The actions block on the drill-down: no table, just the powers.
  if (!showDetail) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        {orgs.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy !== null}
              onClick={() => void act(o.id, "sync")}
            >
              <RefreshCw />
              {t("admin.orgsTable.retrySync")}
            </Button>
            {canGrant ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={() => setGrantTarget(o)}
              >
                <Crown />
                {t("admin.orgsTable.grantPlan")}
              </Button>
            ) : null}
            {canManage && o.status === "active" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={() => void act(o.id, "suspend")}
              >
                <Ban />
                {t("admin.orgsTable.suspend")}
              </Button>
            ) : null}
            {canManage && o.status === "suspended" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={() => void act(o.id, "reactivate")}
              >
                <Undo2 />
                {t("admin.orgsTable.reactivate")}
              </Button>
            ) : null}
            {canManage ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={() => setCreditTarget(o)}
              >
                <Wallet />
                {t("admin.orgsTable.recordCredit")}
              </Button>
            ) : null}
            {!canManage ? (
              <p className="text-xs text-muted-foreground">
                {t("admin.orgsTable.retrySupportNote")}
              </p>
            ) : null}
          </div>
        ))}

        <CreditDialog
          target={creditTarget}
          onClose={() => setCreditTarget(null)}
          onDone={() => {
            setCreditTarget(null);
            router.refresh();
          }}
        />
        <GrantPlanDialog
          org={grantTarget}
          plans={plans}
          onClose={() => setGrantTarget(null)}
          onDone={() => {
            setGrantTarget(null);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">{t("admin.orgsTable.colOrganization")}</TableHead>
            <TableHead>{t("admin.orgsTable.colAccount")}</TableHead>
            <TableHead>{t("admin.orgsTable.colPlan")}</TableHead>
            <TableHead>{t("admin.orgsTable.colGateway")}</TableHead>
            <TableHead className="text-right">{t("admin.orgsTable.colRevenue")}</TableHead>
            <TableHead className="text-right">{t("admin.orgsTable.colUpstream")}</TableHead>
            <TableHead className="text-right">{t("admin.orgsTable.colKeys")}</TableHead>
            <TableHead className="pr-4 text-right">{t("admin.orgsTable.colActions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orgs.map((o) => {
            const overCap =
              o.hardCapCents !== null && o.periodCostUsd * 100 > o.hardCapCents;
            return (
              <TableRow key={o.id}>
                <TableCell className="pl-4 font-medium">
                  <Link href={`/admin/orgs/${o.id}`} className="hover:underline">
                    {o.name}
                  </Link>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {o.slug}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant={orgStatusTone(o.status)}>{enumLabel(o.status, t)}</Badge>
                  {o.subStatus ? (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {o.subStatus}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {o.planCode ? (
                    <Badge variant="secondary">{o.planCode}</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">{t("admin.orgsTable.noPlan")}</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={entitlementTone(o.entitlementStatus)}>
                    {o.entitlementStatus ?? t("admin.orgsTable.none")}
                  </Badge>
                  {o.entitlementStatus === "failed" && o.entitlementError ? (
                    <p className="mt-1 max-w-44 truncate text-xs text-destructive">
                      {o.entitlementError}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell
                  className={`text-right tabular-nums ${overCap ? "text-destructive" : ""}`}
                >
                  {usd(o.periodCostUsd)}
                  {overCap ? (
                    <span className="block text-xs">{t("admin.orgsTable.overCap")}</span>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {usd(o.periodCostUpstreamUsd)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{o.keyCount}</TableCell>
                <TableCell className="pr-4 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      nativeButton={false}
                      render={<Link href={`/admin/orgs/${o.id}`} />}
                    >
                      {t("admin.orgsTable.open")}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("admin.orgsTable.actionsFor", { name: o.name })}
                            disabled={busy !== null}
                          />
                        }
                      >
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem
                          disabled={busy !== null}
                          onClick={() => void act(o.id, "sync")}
                        >
                          <RefreshCw />
                          {t("admin.orgsTable.retrySync")}
                        </DropdownMenuItem>
                        {canGrant ? (
                          <DropdownMenuItem onClick={() => setGrantTarget(o)}>
                            <Crown />
                            {t("admin.orgsTable.grantPlan")}
                          </DropdownMenuItem>
                        ) : null}
                        {canManage ? (
                          <DropdownMenuItem onClick={() => setCreditTarget(o)}>
                            <Wallet />
                            {t("admin.orgsTable.recordCredit")}
                          </DropdownMenuItem>
                        ) : null}
                        {canManage ? <DropdownMenuSeparator /> : null}
                        {canManage && o.status === "active" ? (
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={busy !== null}
                            onClick={() => void act(o.id, "suspend")}
                          >
                            <Ban />
                            {t("admin.orgsTable.suspend")}
                          </DropdownMenuItem>
                        ) : null}
                        {canManage && o.status === "suspended" ? (
                          <DropdownMenuItem
                            disabled={busy !== null}
                            onClick={() => void act(o.id, "reactivate")}
                          >
                            <Undo2 />
                            {t("admin.orgsTable.reactivate")}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <CreditDialog
        target={creditTarget}
        onClose={() => setCreditTarget(null)}
        onDone={() => {
          setCreditTarget(null);
          router.refresh();
        }}
      />
      <GrantPlanDialog
        org={grantTarget}
        plans={plans}
        onClose={() => setGrantTarget(null)}
        onDone={() => {
          setGrantTarget(null);
          router.refresh();
        }}
      />
    </div>
  );
}

function CreditDialog({
  target,
  onClose,
  onDone,
}: {
  target: AdminOrgItem | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const [amount, setAmount] = React.useState("");
  const [currency, setCurrency] = React.useState<"TND" | "USD">("TND");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (target) {
      setAmount("");
      setCurrency("TND");
      setReason("");
    }
  }, [target]);

  async function submit() {
    if (!target) return;
    const major = Number.parseFloat(amount);
    if (!Number.isFinite(major) || major === 0) {
      toast.error(t("admin.orgsTable.enterNonZero"));
      return;
    }
    const amountCents = Math.round(major * 100);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: target.id,
          amountCents,
          currency,
          reason,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;
      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.orgsTable.creditFailed"));
        return;
      }
      toast.success(t("admin.orgsTable.creditRecorded"));
      onDone();
    } catch {
      toast.error(t("admin.orgsTable.nothingRecorded"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={(open) => (!open ? onClose() : null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.orgsTable.creditTitle")}</DialogTitle>
          <DialogDescription>
            {t("admin.orgsTable.creditDescription", {
              name: target?.name ?? t("admin.orgsTable.creditTheCustomer"),
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.orgsTable.amount")}</span>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={t("admin.orgsTable.amountPlaceholder")}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as "TND" | "USD")}
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                aria-label={t("admin.orgsTable.currency")}
              >
                <option value="TND">TND</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.orgsTable.reason")}</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder={t("admin.orgsTable.reasonPlaceholder")}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
            />
          </label>
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            {t("admin.orgsTable.cancel")}
          </DialogClose>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? t("admin.orgsTable.recording") : t("admin.orgsTable.recordCreditBtn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
