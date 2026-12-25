"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, Plus } from "lucide-react";
import { toast } from "sonner";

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
import { Input } from "@/components/ui/input";
import { dateTime } from "@/lib/dashboard/format";
import { useLocale, useT } from "@/lib/i18n/client";
import { enumLabel } from "@/lib/i18n/enums";

export interface ActivationCodeItem {
  id: string;
  planCode: string;
  planName: string;
  planInterval: string;
  hint: string;
  status: "unused" | "redeemed" | "void";
  createdAt: string;
  createdByUsername: string | null;
  assignedOrganizationId: string | null;
  assignedOrganizationName: string | null;
  redeemedByOrganizationId: string | null;
  redeemedByOrganizationName: string | null;
  redeemedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface ActivationCodePlanOption {
  code: string;
  name: string;
}

export interface ActivationCodeOrgOption {
  id: string;
  name: string;
}

/**
 * ActivationCodeManager — single-use codes that start one paid month.
 *
 * A code is money with no customer attached until it is redeemed: so
 * creating is `owner` only (the server enforces it; this only hides the
 * button), there is NO delete (a redeemed code is the record of a purchased
 * month), and the plaintext is shown ONCE in the reveal dialog — the list
 * reads only the 4-character hint.
 */
export function ActivationCodeManager({
  codes,
  plans,
  organizations,
  canManage,
}: {
  codes: ActivationCodeItem[];
  plans: ActivationCodePlanOption[];
  organizations: ActivationCodeOrgOption[];
  canManage: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);

  const [planCode, setPlanCode] = React.useState(plans[0]?.code ?? "pro");
  const [count, setCount] = React.useState("1");
  const [assignOrg, setAssignOrg] = React.useState("");
  const [revealed, setRevealed] = React.useState<string[]>([]);

  async function voidCode(item: ActivationCodeItem) {
    setBusy(item.id);
    try {
      const res = await fetch(`/api/admin/activation-codes/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: item.status !== "unused" || !item.planCode ? true : false }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.activation.changeFailed"));
        return;
      }
      toast.success(
        item.status === "void"
          ? t("admin.activation.liveAgain", { hint: item.hint })
          : t("admin.activation.voided", { hint: item.hint }),
      );
      router.refresh();
    } catch {
      toast.error(t("admin.activation.networkFailed"));
    } finally {
      setBusy(null);
    }
  }

  async function create() {
    setBusy("new");
    try {
      const res = await fetch("/api/admin/activation-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode,
          count: Number(count) || 1,
          assignOrganizationId: assignOrg || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { codes?: { id: string; code: string }[]; error?: { message?: string } }
        | null;

      if (!res.ok || !data?.codes) {
        toast.error(localize(data?.error?.message) ?? t("admin.activation.createFailed"));
        return;
      }
      setCreating(false);
      setRevealed(data.codes.map((c) => c.code));
      setCount("1");
      setAssignOrg("");
      router.refresh();
    } catch {
      toast.error(t("admin.activation.nothingCreated"));
    } finally {
      setBusy(null);
    }
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(revealed.join("\n"));
      toast.success(t("admin.activation.copied"));
    } catch {
      toast.error(t("admin.activation.copyFailed"));
    }
  }

  return (
    <>
      <div className="flex items-center justify-end">
        {canManage ? (
          <Button size="sm" onClick={() => setCreating(true)} disabled={plans.length === 0}>
            <Plus />
            {t("admin.activation.newCode")}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("admin.activation.viewingOnly")}
          </p>
        )}
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="p-3 pl-4 font-medium">{t("admin.activation.colCode")}</th>
              <th className="p-3 font-medium">{t("admin.activation.colPlan")}</th>
              <th className="p-3 font-medium">{t("admin.activation.colStatus")}</th>
              <th className="p-3 font-medium">{t("admin.activation.colCreatedBy")}</th>
              <th className="p-3 font-medium">{t("admin.activation.colRedeemedBy")}</th>
              <th className="p-3 font-medium">{t("admin.activation.colMonth")}</th>
              <th className="p-3 pr-4 text-right font-medium">{t("admin.activation.colState")}</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c.id} className="border-b border-border/60 last:border-0">
                <td className="p-3 pl-4 font-mono font-medium">…{c.hint}</td>
                <td className="p-3">
                  {c.planName}
                  <span className="text-xs text-muted-foreground"> · {enumLabel(c.planInterval, t)}</span>
                </td>
                <td className="p-3">
                  <Badge variant={c.status === "redeemed" ? "default" : c.status === "void" ? "outline" : "secondary"}>
                    {enumLabel(c.status, t)}
                  </Badge>
                  {c.assignedOrganizationName ? (
                    <span className="mt-1 block text-[10px] text-muted-foreground">
                      {t("admin.activation.forOrg", { name: c.assignedOrganizationName })}
                    </span>
                  ) : null}
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {c.createdByUsername ?? "—"}
                  <span className="mt-0.5 block">{dateTime(c.createdAt, locale)}</span>
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {c.redeemedByOrganizationName ?? "—"}
                  {c.redeemedAt ? (
                    <span className="mt-0.5 block">{dateTime(c.redeemedAt, locale)}</span>
                  ) : null}
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {c.periodStart && c.periodEnd
                    ? `${new Date(c.periodStart).toLocaleDateString("en-GB", { timeZone: "UTC" })} → ${new Date(
                        c.periodEnd,
                      ).toLocaleDateString("en-GB", { timeZone: "UTC" })}`
                    : "—"}
                </td>
                <td className="p-3 pr-4 text-right">
                  {c.status === "unused" && canManage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy !== null}
                      onClick={() => voidCode(c)}
                    >
                      {busy === c.id ? "…" : t("admin.activation.void")}
                    </Button>
                  ) : c.status === "void" && canManage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy !== null}
                      onClick={() => voidCode(c)}
                    >
                      {busy === c.id ? "…" : t("admin.activation.reactivate")}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {codes.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {t("admin.activation.empty")}
          </p>
        ) : null}
      </div>

      {/* Create dialog */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("admin.activation.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("admin.activation.createDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-2">
              <label htmlFor="activation-plan" className="text-sm font-medium">
                {t("admin.activation.plan")}
              </label>
              <select
                id="activation-plan"
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              >
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {t("admin.activation.monthly", { name: p.name })}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <label htmlFor="activation-count" className="text-sm font-medium">
                  {t("admin.activation.howMany")}
                </label>
                <Input
                  id="activation-count"
                  type="number"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor="activation-assign" className="text-sm font-medium">
                  {t("admin.activation.reservedFor")}
                </label>
                <select
                  id="activation-assign"
                  value={assignOrg}
                  onChange={(e) => setAssignOrg(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="">{t("admin.activation.anyAccount")}</option>
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("admin.activation.note")}
            </p>
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {t("admin.activation.cancel")}
            </DialogClose>
            <Button disabled={busy !== null || !planCode} onClick={create}>
              {busy === "new" ? t("admin.activation.creating") : t("admin.activation.createCode")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-time reveal */}
      <Dialog open={revealed.length > 0} onOpenChange={(open) => (!open ? setRevealed([]) : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("admin.activation.revealTitle")}</DialogTitle>
            <DialogDescription>
              {t("admin.activation.revealDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {revealed.map((code) => (
              <div
                key={code}
                className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-base tracking-wider"
              >
                {code}
              </div>
            ))}
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {t("admin.activation.close")}
            </DialogClose>
            <Button onClick={copyAll}>
              <Copy />
              {t("admin.activation.copy")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
