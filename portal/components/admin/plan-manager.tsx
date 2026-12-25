"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Plus, Pencil } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { compact, usd, usdPrecise } from "@/lib/dashboard/format";

import type { PlanAdminRow } from "@/lib/admin/plans";
import { useT } from "@/lib/i18n/client";
import { enumLabel } from "@/lib/i18n/enums";

const FIELD =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

/**
 * PlanManager — the catalog editor.
 *
 * WHY THERE IS NO `overage_markup_bps` FIELD. That is not an oversight.
 * The identity `overage_markup_bps === rate_multiplier_bps − 10000` is
 * enforced by `tests/security.test.ts` and holds on every row in
 * production. Exposing both fields would let an operator set a multiplier
 * and a markup that disagree, and nothing would fail: every invoice
 * would simply be wrong by the difference. So the server DERIVES the
 * markup from the multiplier on every write, and this form sends only
 * the multiplier — the derived value is shown read-only underneath so
 * the relationship is visible rather than hidden.
 *
 * RETIRE, NOT DELETE. There is no delete button and there will not be
 * one: `subscriptions.plan_id` is a NOT NULL foreign key, so removing a
 * plan any customer is on would either error or orphan their
 * subscription. Archiving hides it from `/api/plans` and the pricing
 * page while leaving every live subscription intact.
 */
export function PlanManager({
  plans,
  canEdit,
}: {
  plans: PlanAdminRow[];
  canEdit: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = React.useState<PlanAdminRow | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);

  async function toggleArchive(plan: PlanAdminRow) {
    setBusy(plan.id);
    try {
      const restore = !plan.public;
      const res = await fetch(`/api/admin/plans/${plan.id}?action=${restore ? "restore" : ""}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.planMgr.changeFailed"));
        return;
      }
      toast.success(
        restore
          ? t("admin.planMgr.publishedAgain", { name: plan.name })
          : t("admin.planMgr.retiredToast", { name: plan.name }),
      );
      router.refresh();
    } catch {
      toast.error(t("admin.planMgr.networkFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end">
        {canEdit ? (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus />
            {t("admin.planMgr.newPlan")}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("admin.planMgr.viewingOnly")}
          </p>
        )}
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">{t("admin.planMgr.colPlan")}</TableHead>
              <TableHead className="text-right">{t("admin.planMgr.colPrice")}</TableHead>
              <TableHead className="text-right">{t("admin.planMgr.colIncluded")}</TableHead>
              <TableHead className="text-right">{t("admin.planMgr.colHardCap")}</TableHead>
              <TableHead className="text-right">{t("admin.planMgr.colMultiplier")}</TableHead>
              <TableHead className="text-right">{t("admin.planMgr.colMarkup")}</TableHead>
              <TableHead>{t("admin.planMgr.colLimits")}</TableHead>
              <TableHead className="text-right">{t("admin.planMgr.colSubscribers")}</TableHead>
              <TableHead className="pr-4 text-right">{t("admin.planMgr.colActions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plans.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="pl-4 font-medium">
                  {p.name}
                  <span className="block font-mono text-xs text-muted-foreground">
                    {p.code}
                    {p.trialDays > 0
                      ? ` · ${t("admin.planMgr.trialDays", { days: String(p.trialDays) })}`
                      : ""}
                  </span>
                  {!p.public ? (
                    <Badge variant="secondary" className="mt-1">
                      {t("admin.planMgr.retired")}
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {usd(p.priceCents / 100)}
                  <span className="block text-xs text-muted-foreground">
                    {t("admin.planMgr.perInterval", { interval: enumLabel(p.interval, t) })}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {usdPrecise(p.includedSpendCents / 100)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {p.hardCapCents === null ? "—" : usd(p.hardCapCents / 100)}
                </TableCell>
                <TableCell className="text-right tabular-nums font-medium">
                  {(p.rateMultiplierBps / 10000).toFixed(2)}×
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {(p.overageMarkupBps / 10000).toFixed(2)}×
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {p.rpmLimit
                    ? t("admin.planMgr.rpm", { rpm: String(p.rpmLimit) })
                    : "∞ rpm"}{" "}
                  ·{" "}
                  {p.tpmLimit
                    ? t("admin.planMgr.tpm", { tpm: `${(p.tpmLimit / 1000).toFixed(0)}k` })
                    : "∞ tpm"}
                  <span className="block">{p.models.join(", ")}</span>
                  <span className="block">
                    {/* 0039: the pool is the sum — showing per-key figures
                        here made a shared 50M look like two 25M caps. */}
                    {(Object.values(p.tokenLimits ?? {}).reduce(
                      (sum, n) => sum + (Number(n) > 0 ? Number(n) : 0),
                      0,
                    ) > 0
                      ? t("admin.planMgr.sharedPerPeriod", {
                          count: compact(
                            Object.values(p.tokenLimits ?? {}).reduce(
                              (sum, n) => sum + (Number(n) > 0 ? Number(n) : 0),
                              0,
                            ),
                          ),
                        })
                      : t("admin.planMgr.noTokenCap"))}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{p.subscriberCount}</TableCell>
                <TableCell className="pr-4 text-right">
                  <div className="flex justify-end gap-1">
                    {canEdit ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => setEditing(p)}
                        >
                          <Pencil />
                          {t("admin.planMgr.edit")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => void toggleArchive(p)}
                        >
                          {p.public ? <Archive /> : <ArchiveRestore />}
                          {p.public ? t("admin.planMgr.retire") : t("admin.planMgr.restore")}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <PlanDialog
        open={creating || editing !== null}
        plan={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onDone={() => {
          setCreating(false);
          setEditing(null);
          router.refresh();
        }}
      />
    </>
  );
}

function PlanDialog({
  open,
  plan,
  onClose,
  onDone,
}: {
  open: boolean;
  plan: PlanAdminRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [priceCents, setPriceCents] = React.useState("");
  const [includedCents, setIncludedCents] = React.useState("");
  const [hardCapCents, setHardCapCents] = React.useState("");
  const [multiplier, setMultiplier] = React.useState("1.30");
  const [rpm, setRpm] = React.useState("");
  const [tpm, setTpm] = React.useState("");
  const [maxKeys, setMaxKeys] = React.useState("1");
  const [trialDays, setTrialDays] = React.useState("0");
  const [models, setModels] = React.useState("");
  const [tokenLimits, setTokenLimits] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setCode(plan?.code ?? "");
    setName(plan?.name ?? "");
    setPriceCents(plan ? String(plan.priceCents) : "");
    setIncludedCents(plan ? String(plan.includedSpendCents) : "0");
    setHardCapCents(plan?.hardCapCents == null ? "" : String(plan.hardCapCents));
    setMultiplier(plan ? (plan.rateMultiplierBps / 10000).toFixed(2) : "1.30");
    setRpm(plan?.rpmLimit == null ? "" : String(plan.rpmLimit));
    setTpm(plan?.tpmLimit == null ? "" : String(plan.tpmLimit));
    setMaxKeys(plan ? String(plan.maxKeys) : "1");
    setTrialDays(plan ? String(plan.trialDays) : "0");
    setModels(plan?.models.join(", ") ?? "");
    // 0039: seed with the plan's TOTAL, not a per-model split — the editor
    // must not teach an operator that aliases carry separate caps.
    setTokenLimits(
      plan
        ? String(
            Object.values(plan.tokenLimits ?? {}).reduce(
              (sum, n) => sum + (Number(n) > 0 ? Number(n) : 0),
              0,
            ),
          )
        : "50000000",
    );
  }, [open, plan]);

  const mult = Number.parseFloat(multiplier);
  const derivedMarkup = Number.isFinite(mult) ? (mult - 1) * 100 : null;

  async function submit() {
    setBusy(true);
    try {
      const body = {
        code: code.trim(),
        name: name.trim(),
        priceCents: Math.round(Number(priceCents)),
        includedSpendCents: Math.round(Number(includedCents || "0")),
        hardCapCents: hardCapCents.trim() === "" ? null : Math.round(Number(hardCapCents)),
        rateMultiplierBps: Math.round(mult * 10000),
        rpmLimit: rpm.trim() === "" ? null : Number(rpm),
        tpmLimit: tpm.trim() === "" ? null : Number(tpm),
        maxKeys: Number(maxKeys || "1"),
        trialDays: Number(trialDays || "0"),
        models: models.split(",").map((m) => m.trim()).filter(Boolean),
        // 0039: ONE shared pool in RAW TOKENS (not millions). A bare number
        // is stored on the first model alias, which is where the total is
        // written; several entries are kept as allocations whose SUM is the
        // pool. Empty = unlimited (fail-open for plans without budgets).
        tokenLimits: (() => {
          const firstAlias = models.split(",").map((m) => m.trim()).filter(Boolean)[0] ?? "fast";
          const entries = tokenLimits
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((pair) => {
              if (!pair.includes(":")) {
                const n = Math.max(0, Math.round(Number(pair)));
                return Number.isFinite(n) ? ([firstAlias, n] as const) : null;
              }
              const [k, v] = pair.split(":").map((s) => s.trim());
              const n = Math.max(0, Math.round(Number(v)));
              return k && Number.isFinite(n) ? ([k, n] as const) : null;
            })
            .filter((e): e is readonly [string, number] => e !== null);
          return Object.fromEntries(entries);
        })(),
      };

      const res = await fetch(plan ? `/api/admin/plans/${plan.id}` : "/api/admin/plans", {
        method: plan ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.planMgr.saveFailed"));
        return;
      }
      toast.success(
        plan
          ? t("admin.planMgr.updated", { name: body.name })
          : t("admin.planMgr.created", { name: body.name }),
      );
      onDone();
    } catch {
      toast.error(t("admin.planMgr.nothingSaved"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : null)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {plan
              ? t("admin.planMgr.editTitle", { name: plan.name })
              : t("admin.planMgr.newTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("admin.planMgr.dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.code")}</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} className={FIELD} placeholder="starter" />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={FIELD} placeholder="Starter" />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.priceCents")}</span>
            <input type="number" value={priceCents} onChange={(e) => setPriceCents(e.target.value)} className={FIELD} placeholder="1613" />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.includedCents")}</span>
            <input type="number" value={includedCents} onChange={(e) => setIncludedCents(e.target.value)} className={FIELD} />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.hardCapCents")}</span>
            <input type="number" value={hardCapCents} onChange={(e) => setHardCapCents(e.target.value)} className={FIELD} />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.rateMultiplier")}</span>
            <input value={multiplier} onChange={(e) => setMultiplier(e.target.value)} className={FIELD} />
            <span className="text-xs text-muted-foreground">
              {derivedMarkup === null ? (
                t("admin.planMgr.enterNumber")
              ) : (
                <>
                  {t("admin.planMgr.markupDerived")}{" "}
                  <strong>
                    {((derivedMarkup / 100)).toFixed(2)}×
                  </strong>{" "}
                  {t("admin.planMgr.derivedNotEditable")}
                </>
              )}
            </span>
          </label>

          <label className="grid gap-1.5 text-sm">
            {/* CATALOG METADATA, NOT A LIMITER. `entitlements/sync.ts` pushes
                rpm/tpm/concurrency as null on every sync on purpose: the model
                allowlist is the only request-blocking control. So a value typed
                here is recorded and can be quoted, but nothing enforces it —
                and a customer who read it as a promise would be right to. The
                label says so, because the field looked enforceable. */}
            <span className="font-medium">{t("admin.planMgr.rpmLabel")}</span>
            <input type="number" value={rpm} onChange={(e) => setRpm(e.target.value)} className={FIELD} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.tpmLabel")}</span>
            <input type="number" value={tpm} onChange={(e) => setTpm(e.target.value)} className={FIELD} />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.maxKeys")}</span>
            <input type="number" value={maxKeys} onChange={(e) => setMaxKeys(e.target.value)} className={FIELD} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("admin.planMgr.trialDaysLabel")}</span>
            <input type="number" value={trialDays} onChange={(e) => setTrialDays(e.target.value)} className={FIELD} />
          </label>

          <label className="grid gap-1.5 text-sm sm:col-span-2">
            <span className="font-medium">
              {t("admin.planMgr.sharedPool")}
            </span>
            <input value={tokenLimits} onChange={(e) => setTokenLimits(e.target.value)} className={FIELD} placeholder="50000000" />
            <span className="text-xs text-muted-foreground">
              {t("admin.planMgr.sharedPoolHint")} <code>50000000</code>{" "}
              {t("admin.planMgr.sharedPoolHint2")} <code>fast:50000000</code>
              {t("admin.planMgr.sharedPoolHint3")}
            </span>
            <span className="text-xs font-medium">
              {t("admin.planMgr.pool")} {(() => {
                const total = tokenLimits
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((pair) => Number(pair.includes(":") ? pair.split(":")[1]?.trim() : pair))
                  .reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
                return total > 0
                  ? t("admin.planMgr.tokensPerPeriod", { count: compact(total) })
                  : t("admin.planMgr.unlimited");
              })()}
            </span>
          </label>

          <label className="grid gap-1.5 text-sm sm:col-span-2">
            <span className="font-medium">{t("admin.planMgr.models")}</span>
            <input value={models} onChange={(e) => setModels(e.target.value)} className={FIELD} placeholder="fast, smart" />
            <span className="text-xs text-muted-foreground">
              {t("admin.planMgr.modelsHint")}
            </span>
          </label>
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            {t("admin.planMgr.cancel")}
          </DialogClose>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy
              ? t("admin.planMgr.saving")
              : plan
                ? t("admin.planMgr.saveChanges")
                : t("admin.planMgr.createPlan")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}