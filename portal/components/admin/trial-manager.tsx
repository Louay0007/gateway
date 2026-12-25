"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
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
import { useLocale, useT } from "@/lib/i18n/client";

export interface TrialCodeItem {
  id: string;
  code: string;
  trialDays: number;
  maxRedemptions: number;
  redeemedCount: number;
  liveRedemptions: number;
  models: string[];
  validUntil: string;
  active: boolean;
}

/**
 * TrialManager — campaign codes.
 *
 * Until now `trial_codes` had no writer in application code: creating a
 * marketing code meant a shell on the box. This is the same power with an
 * audit row and a role check.
 *
 * THERE IS NO DELETE. `trial_redemptions.trial_code_id` cascades, so deleting a
 * code would erase everyone who redeemed it — a campaign's only evidence that
 * it worked. Deactivating refuses new redemptions and keeps the history.
 *
 * THE USED COUNT COMES FROM THE ROWS, not `trial_codes.redeemed_count`: that
 * column is incremented on redemption and defensively decremented on rollback,
 * so it can drift. `liveRedemptions` is the answer to "how many people".
 */
export function TrialManager({
  codes,
  canManage,
}: {
  codes: TrialCodeItem[];
  canManage: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);

  const [code, setCode] = React.useState("");
  const [days, setDays] = React.useState("3");
  const [maxRedemptions, setMaxRedemptions] = React.useState("0");
  const [models, setModels] = React.useState("fast,smart");

  async function toggle(item: TrialCodeItem) {
    setBusy(item.id);
    try {
      const res = await fetch(`/api/admin/trials/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !item.active }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;

      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.trialMgr.changeFailed"));
        return;
      }
      toast.success(
        item.active
          ? t("admin.trialMgr.deactivated", { code: item.code })
          : t("admin.trialMgr.liveAgain", { code: item.code }),
      );
      router.refresh();
    } catch {
      toast.error(t("admin.trialMgr.networkFailed"));
    } finally {
      setBusy(null);
    }
  }

  async function create() {
    setBusy("new");
    try {
      const res = await fetch("/api/admin/trials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim(),
          trialDays: Number(days),
          maxRedemptions: Number(maxRedemptions),
          models: models
            .split(",")
            .map((m) => m.trim())
            .filter(Boolean),
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;

      if (!res.ok) {
        toast.error(localize(data?.error?.message) ?? t("admin.trialMgr.createFailed"));
        return;
      }
      toast.success(t("admin.trialMgr.created", { code: code.trim().toUpperCase() }));
      setCreating(false);
      setCode("");
      router.refresh();
    } catch {
      toast.error(t("admin.trialMgr.nothingCreated"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end">
        {canManage ? (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus />
            {t("admin.trialMgr.newCode")}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("admin.trialMgr.viewingOnly")}
          </p>
        )}
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="p-3 pl-4 font-medium">{t("admin.trialMgr.colCode")}</th>
              <th className="p-3 font-medium">{t("admin.trialMgr.colTrial")}</th>
              <th className="p-3 font-medium">{t("admin.trialMgr.colUsed")}</th>
              <th className="p-3 font-medium">{t("admin.trialMgr.colModels")}</th>
              <th className="p-3 font-medium">{t("admin.trialMgr.colValidUntil")}</th>
              <th className="p-3 pr-4 text-right font-medium">{t("admin.trialMgr.colState")}</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c.id} className="border-b border-border/60 last:border-0">
                <td className="p-3 pl-4 font-mono font-medium">{c.code}</td>
                <td className="p-3">{t("admin.trialMgr.daysShort", { days: String(c.trialDays) })}</td>
                <td className="p-3 tabular-nums">
                  {c.liveRedemptions}
                  <span className="text-muted-foreground">
                    {" / "}
                    {c.maxRedemptions === 0 ? "∞" : c.maxRedemptions}
                  </span>
                </td>
                <td className="p-3 text-xs text-muted-foreground">{c.models.join(", ")}</td>
                <td className="p-3 text-xs text-muted-foreground">
                  {new Date(c.validUntil).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US")}
                </td>
                <td className="p-3 pr-4 text-right">
                  <Badge variant={c.active ? "default" : "outline"}>
                    {c.active ? t("admin.trialMgr.live") : t("admin.trialMgr.off")}
                  </Badge>
                  {canManage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-2"
                      disabled={busy !== null}
                      onClick={() => toggle(c)}
                    >
                      {busy === c.id
                        ? "…"
                        : c.active
                          ? t("admin.trialMgr.deactivate")
                          : t("admin.trialMgr.activate")}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {codes.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {t("admin.trialMgr.empty")}
          </p>
        ) : null}
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("admin.trialMgr.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("admin.trialMgr.createDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-2">
              <label htmlFor="trial-code" className="text-sm font-medium">
                {t("admin.trialMgr.code")}
              </label>
              <Input
                id="trial-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="SPRING26"
                maxLength={64}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <label htmlFor="trial-days" className="text-sm font-medium">
                  {t("admin.trialMgr.days")}
                </label>
                <Input
                  id="trial-days"
                  type="number"
                  min={1}
                  max={365}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor="trial-max" className="text-sm font-medium">
                  {t("admin.trialMgr.maxRedemptions")}
                </label>
                <Input
                  id="trial-max"
                  type="number"
                  min={0}
                  value={maxRedemptions}
                  onChange={(e) => setMaxRedemptions(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">{t("admin.trialMgr.unlimited")}</p>
              </div>
            </div>
            <div className="grid gap-2">
              <label htmlFor="trial-models" className="text-sm font-medium">
                {t("admin.trialMgr.models")}
              </label>
              <Input
                id="trial-models"
                value={models}
                onChange={(e) => setModels(e.target.value)}
                placeholder="fast,smart"
              />
              <p className="text-xs text-muted-foreground">{t("admin.trialMgr.modelsHint")}</p>
            </div>
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {t("admin.trialMgr.cancel")}
            </DialogClose>
            <Button disabled={busy !== null || code.trim().length < 3} onClick={create}>
              {busy ? t("admin.trialMgr.creating") : t("admin.trialMgr.createCode")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
