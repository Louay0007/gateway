"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import {
  Check,
  Copy,
  EllipsisVertical,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react";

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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiSend, useApi } from "@/lib/api/use-api";
import type { KeyView, SubscriptionBundle } from "@/lib/api/types";
import { ErrorState, FirstUseState, PaywallState, RefreshingBar, PanelSkeleton } from "@/components/dashboard/states";
import { Panel } from "@/components/dashboard/panel";
import { whatsappPlanLink } from "@/lib/whatsapp";
import { relativeTime } from "@/lib/dashboard/format";
import { keyHealth } from "@/lib/dashboard/key-health";
import { needsAttention, quotaTone } from "@/lib/dashboard/quota-tone";
import { toast } from "sonner";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * KeysView — the API-key manager, live.
 *
 * This component used to generate keys with `crypto.getRandomValues` and
 * keep them in `useState`: the create, list and revoke endpoints had no
 * caller in the product at all. Every mutation now goes to the real route,
 * which means every rule in `lib/keys/service.ts` is finally enforced in
 * the place a customer meets it:
 *
 *   - `POST /api/keys` answers `402 payment_required` when the org has no
 *     live plan. That is not an error to retry — it is the paywall, so it
 *     renders the paywall panel instead of a toast.
 *   - `409` when the plan's key ceiling is reached. The button is disabled
 *     when the bundle says so; this is the server disagreeing, and it
 *     wins.
 *   - The plaintext comes back ONCE in the create response and is held in
 *     one piece of state that is cleared when the customer acknowledges it.
 *     There is no code path that can fetch it again, which is the same
 *     promise the backend makes.
 *
 * `revoke` is destructive and irreversible (LiteLLM soft-deletes, but the
 * credential stops authenticating immediately), so it is confirmed and the
 * row stays in the list, dimmed — the ledger rows that reference it must
 * stay readable.
 */
export function KeysView() {
  const t = useT();
  const locale = useLocale();
  const { data, error, loading, refreshing, reload, set } = useApi<{
    keys: KeyView[];
  }>("/api/keys");
  const bundle = useApi<SubscriptionBundle>("/api/subscription", { pollMs: 30_000 });

  const [plaintext, setPlaintext] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [revokeTarget, setRevokeTarget] = React.useState<KeyView | null>(null);
  const [revoking, setRevoking] = React.useState(false);

  const keys = data?.keys ?? [];
  const plan = bundle.data?.plan ?? null;
  const activeCount = keys.length; // /api/keys returns ACTIVE keys only
  const maxKeys = plan?.maxKeys ?? bundle.data?.keys.max ?? null;
  const atCeiling = maxKeys !== null && activeCount >= maxKeys;
  const noPlan = bundle.data?.account.kind === "free";
  const slotPct = maxKeys ? Math.min(100, Math.round((activeCount / maxKeys) * 100)) : 0;
  const slotTone = quotaTone(activeCount, maxKeys);

  /** Refresh both: a create changes the key list AND the bundle's count. */
  function refreshAll() {
    reload();
    bundle.reload();
  }

  async function createKey() {
    const name = newName.trim();
    if (!name || creating) return;

    setCreating(true);
    // Models come from the plan, never from the user: the service
    // validates them as a subset anyway, and a hand-picked list can only
    // ever be wrong.
    const models = plan?.models ?? [];

    const result = await apiSend<{ key: KeyView; plaintext: string }>("/api/keys", {
      body: { name, models },
    });

    setCreating(false);

    if ("error" in result) {
      if (result.error.code === "payment_required") {
        toast.error(t("dash.keys.toastChoosePlan"));
        setCreateOpen(false);
        bundle.reload();
        return;
      }
      toast.error(localize(result.error.message));
      return;
    }

    setPlaintext(result.data.plaintext);
    set({ keys: [result.data.key, ...(data?.keys ?? [])] });
    setNewName("");
    setCreateOpen(false);
    refreshAll();
    toast.success(t("dash.keys.toastCreated", { name }));
  }

  async function revoke(key: KeyView) {
    if (revoking) return;
    setRevoking(true);

    const result = await apiSend<{ id: string; revokedAt: string }>(
      `/api/keys/${key.id}`,
      { method: "DELETE" },
    );

    setRevoking(false);
    setRevokeTarget(null);

    if ("error" in result) {
      // Revoke is upstream-first: if the gateway refused, the key is STILL
      // LIVE. Saying otherwise would be the worst possible lie here.
      toast.error(localize(result.error.message));
      return;
    }

    set({ keys: (data?.keys ?? []).filter((k) => k.id !== key.id) });
    refreshAll();
    toast.success(t("dash.keys.toastRevoked", { name: key.name }));
  }

  // ── States ───────────────────────────────────────────────────────────
  if (loading) return <PanelSkeleton rows={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (noPlan) {
    return (
      <div className="grid gap-4">
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
          {t("dash.keys.paidFeature")}
        </p>
        <PaywallState
          cta={
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={whatsappPlanLink()} target="_blank" rel="noopener noreferrer" />}
            >
              {t("dash.overview.whatsapp")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <>
      <RefreshingBar show={refreshing} />

      <PageHeader
        size="console"
        lede={t("dash.keys.lede")}
        actions={
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={refreshAll}
              aria-label={t("dash.keys.refresh")}
              disabled={refreshing}
            >
              <RefreshCw className={refreshing ? "animate-spin" : undefined} />
            </Button>
            <Button
              size="sm"
              disabled={atCeiling || creating}
              title={
                atCeiling
                  ? t("dash.keys.createDisabled", { max: String(maxKeys) })
                  : undefined
              }
              onClick={() => setCreateOpen(true)}
            >
              <Plus />
              {t("dash.keys.create")}
            </Button>
          </>
        }
      />

      {slotTone === "watching" || needsAttention(slotTone) ? (
        <p className="rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">
            {atCeiling
              ? t("dash.keys.slotsAll", { max: String(maxKeys) })
              : t("dash.keys.slotsSome", {
                  active: String(activeCount),
                  max: String(maxKeys),
                })}
          </span>{" "}
          {atCeiling
            ? t("dash.keys.revokeToCreate")
            : t("dash.keys.revokeToFree")}
        </p>
      ) : null}

      {plaintext ? (
        <div className="grid gap-3 rounded-xl border border-warning/40 bg-warning/5 px-4 py-4 sm:px-6">
          <div className="grid gap-1">
            <p className="flex items-center gap-2 text-base font-medium text-foreground">
              <TriangleAlert className="size-4 text-warning" aria-hidden />
              {t("dash.keys.copyNow")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("dash.keys.copyOnce")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 font-mono text-sm break-all">
              {plaintext}
            </code>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(plaintext);
                  toast.success(t("dash.keys.copied"));
                } catch {
                  toast.error(t("dash.keys.copyFailed"));
                }
              }}
            >
              <Copy />
              {t("dash.keys.copy")}
            </Button>
            <Button variant="ghost" onClick={() => setPlaintext(null)}>
              <Check />
              {t("dash.keys.stored")}
            </Button>
          </div>
        </div>
      ) : null}

      <Panel
        header={t("dash.keys.panelTitle")}
        description={t("dash.keys.panelDescription")}
        action={
          <div className="grid w-full gap-1.5 sm:w-56">
            <p className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium tabular-nums">
                {activeCount} / {maxKeys ?? "—"}
              </span>
              <span className="text-muted-foreground">
                {plan
                  ? t("dash.keys.slotsUsedOn", { plan: plan.name })
                  : t("dash.keys.slotsUsed")}
              </span>
            </p>
            <Progress
              value={slotPct}
              aria-label={t("dash.keys.slotsAria")}
              size="sm"
              className="w-full"
            />
          </div>
        }
        contentClassName="px-0"
      >
          {keys.length === 0 ? (
            <FirstUseState
              className="border-0"
              title={t("dash.keys.emptyTitle")}
              body={t("dash.keys.emptyBody")}
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)} disabled={atCeiling}>
                  <Plus />
                  {t("dash.keys.emptyCta")}
                </Button>
              }
            />
          ) : (
            <Table className="table-fixed min-w-[48rem]">
              {/* Same contract as the gateway-calls table: the table always spans
                  the full card width, the flexible column absorbs the rest,
                  and long names truncate instead of stretching the layout. */}
              {/* Percentages summing to 100% so the table always fills the
                  card exactly, at any width. Models takes the largest share
                  because it holds a variable number of badges. */}
              <colgroup>
                <col className="w-[19%]" />
                <col className="w-[14%]" />
                <col className="w-[27%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[12%]" />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">{t("dash.keys.colName")}</TableHead>
                  <TableHead>{t("dash.keys.colKey")}</TableHead>
                  <TableHead>{t("dash.keys.colModels")}</TableHead>
                  <TableHead>{t("dash.keys.colCreated")}</TableHead>
                  <TableHead>{t("dash.keys.colLastUsed")}</TableHead>
                  <TableHead className="pr-6 text-right">{t("dash.keys.colActions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keys.map((key) => (
                  <TableRow key={key.id}>
                    <TableCell
                      className="max-w-0 truncate pl-6 font-medium"
                      title={key.name}
                    >
                      {key.name}
                      {key.isOwn ? (
                        <Badge variant="outline" className="ml-2">
                          {t("dash.keys.you")}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {key.keyPrefix}…
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {(key.models ?? []).length > 0 ? (
                          key.models!.map((m) => (
                            <Badge key={m} variant="secondary">
                              {m}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {t("dash.keys.unknownModels")}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(key.createdAt).toLocaleDateString(
                        locale === "fr" ? "fr-FR" : "en-US",
                        {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        },
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <KeyHealthCell apiKey={key} />
                    </TableCell>
                    <TableCell className="pr-6 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t("dash.keys.actionsAria", { name: key.name })}
                            />
                          }
                        >
                          <EllipsisVertical />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuLabel className="font-mono text-[11px] text-muted-foreground">
                            {key.keyPrefix}…
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(key.id);
                                toast.success(t("dash.keys.idCopied"));
                              } catch {
                                toast.error(t("dash.keys.idCopyFailed"));
                              }
                            }}
                          >
                            <Copy />
                            {t("dash.keys.copyId")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setRevokeTarget(key)}
                          >
                            <Trash2 />
                            {t("dash.keys.revokeMenu")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
      </Panel>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dash.keys.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("dash.keys.createDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="key-name">{t("dash.keys.nameLabel")}</Label>
              <Input
                id="key-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t("dash.keys.namePlaceholder")}
                maxLength={80}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") void createKey();
                }}
              />
              <p className="text-xs text-muted-foreground">
                {t("dash.keys.nameHint")}
              </p>
            </div>
            <div className="grid gap-2">
              <Label>{t("dash.keys.modelsLabel")}</Label>
              {(plan?.models ?? []).length > 0 ? (
                <div className="flex items-center gap-2 rounded-md border px-3 py-2">
                  <span className="text-sm font-medium">{plan!.models!.join(", ")}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {plan!.models!.length === 1
                      ? t("dash.keys.onlyModel")
                      : t("dash.keys.allowedByPlan")}
                  </span>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t("dash.keys.loadingModels")}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">{t("dash.keys.cancel")}</Button>} />
            <Button
              onClick={() => void createKey()}
              disabled={creating || !newName.trim()}
            >
              <KeyRound />
              {creating ? t("dash.keys.creating") : t("dash.keys.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("dash.keys.revokeTitle", { name: revokeTarget?.name ?? "" })}
            </DialogTitle>
            <DialogDescription>
              {t("dash.keys.revokeDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">{t("dash.keys.keepKey")}</Button>} />
            <Button
              variant="destructive"
              disabled={revoking}
              onClick={() => revokeTarget && void revoke(revokeTarget)}
            >
              <Trash2 />
              {revoking ? t("dash.keys.revoking") : t("dash.keys.revokeKey")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * "Last used" plus the one badge that changes a decision.
 *
 * Two states are worth surfacing and nothing else: a key that has never
 * made a request (the one created and forgotten) and a key that has sat
 * dark for a month (the one to revoke). A healthy key gets no badge —
 * a column of green ticks is noise.
 */
function KeyHealthCell({ apiKey }: { apiKey: KeyView }) {
  const t = useT();
  const locale = useLocale();
  const health = keyHealth(apiKey, new Date(), t);
  return (
    <span className="inline-flex items-center gap-2">
      {relativeTime(apiKey.lastUsedAt, locale)}
      {health.label ? (
        <Badge
          variant={health.state === "stale" ? "outline" : "secondary"}
          title={health.hint ?? undefined}
        >
          {health.label}
        </Badge>
      ) : null}
    </span>
  );
}
