"use client";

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
        toast.error(data?.error?.message ?? "That change could not be applied.");
        return;
      }
      toast.success(item.status === "void" ? `Code …${item.hint} is live again.` : `Code …${item.hint} voided.`);
      router.refresh();
    } catch {
      toast.error("The network request failed. Nothing was changed.");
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
        toast.error(data?.error?.message ?? "That code could not be created.");
        return;
      }
      setCreating(false);
      setRevealed(data.codes.map((c) => c.code));
      setCount("1");
      setAssignOrg("");
      router.refresh();
    } catch {
      toast.error("The network request failed. Nothing was created.");
    } finally {
      setBusy(null);
    }
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(revealed.join("\n"));
      toast.success("Copied.");
    } catch {
      toast.error("Could not copy — select the code and copy it manually.");
    }
  }

  return (
    <>
      <div className="flex items-center justify-end">
        {canManage ? (
          <Button size="sm" onClick={() => setCreating(true)} disabled={plans.length === 0}>
            <Plus />
            New code
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            Viewing only. Creating and voiding a code requires the owner role — a code is money
            with no customer attached.
          </p>
        )}
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="p-3 pl-4 font-medium">Code</th>
              <th className="p-3 font-medium">Plan</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Created by</th>
              <th className="p-3 font-medium">Redeemed by</th>
              <th className="p-3 font-medium">Month</th>
              <th className="p-3 pr-4 text-right font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c.id} className="border-b border-border/60 last:border-0">
                <td className="p-3 pl-4 font-mono font-medium">…{c.hint}</td>
                <td className="p-3">
                  {c.planName}
                  <span className="text-xs text-muted-foreground"> · {c.planInterval}</span>
                </td>
                <td className="p-3">
                  <Badge variant={c.status === "redeemed" ? "default" : c.status === "void" ? "outline" : "secondary"}>
                    {c.status}
                  </Badge>
                  {c.assignedOrganizationName ? (
                    <span className="mt-1 block text-[10px] text-muted-foreground">
                      for {c.assignedOrganizationName}
                    </span>
                  ) : null}
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {c.createdByUsername ?? "—"}
                  <span className="mt-0.5 block">{dateTime(c.createdAt)}</span>
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {c.redeemedByOrganizationName ?? "—"}
                  {c.redeemedAt ? <span className="mt-0.5 block">{dateTime(c.redeemedAt)}</span> : null}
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
                      {busy === c.id ? "…" : "Void"}
                    </Button>
                  ) : c.status === "void" && canManage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy !== null}
                      onClick={() => voidCode(c)}
                    >
                      {busy === c.id ? "…" : "Reactivate"}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {codes.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No activation codes yet. Create one after a sale, send it to the customer on WhatsApp,
            and they apply it at Redeem a code.
          </p>
        ) : null}
      </div>

      {/* Create dialog */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create an activation code</DialogTitle>
            <DialogDescription>
              A single-use code for one month of Zaino Pro or Zaino Max. The month starts when the
              customer applies the code — not now — and lasts one month from that moment. The code
              is shown once, here; copy it into your WhatsApp chat.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-2">
              <label htmlFor="activation-plan" className="text-sm font-medium">
                Plan
              </label>
              <select
                id="activation-plan"
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              >
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} — monthly
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <label htmlFor="activation-count" className="text-sm font-medium">
                  How many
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
                  Reserved for (optional)
                </label>
                <select
                  id="activation-assign"
                  value={assignOrg}
                  onChange={(e) => setAssignOrg(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="">Any account</option>
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              One code = one month, used once. If the customer pays while a month is still running,
              the code is refused then and stays valid for the next month.
            </p>
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button disabled={busy !== null || !planCode} onClick={create}>
              {busy === "new" ? "Creating…" : "Create code"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-time reveal */}
      <Dialog open={revealed.length > 0} onOpenChange={(open) => (!open ? setRevealed([]) : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy the code now — it is not shown again</DialogTitle>
            <DialogDescription>
              Only this dialog contains the full code. After you close it, the console keeps only
              the last four characters.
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
            <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            <Button onClick={copyAll}>
              <Copy />
              Copy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
