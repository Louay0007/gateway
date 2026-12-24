"use client";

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
  const { data, error, loading, refreshing, reload, set } = useApi<{
    keys: KeyView[];
  }>("/api/keys");
  const bundle = useApi<SubscriptionBundle>("/api/subscription");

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
        toast.error("Choose a plan before creating a key.");
        setCreateOpen(false);
        bundle.reload();
        return;
      }
      toast.error(result.error.message);
      return;
    }

    setPlaintext(result.data.plaintext);
    set({ keys: [result.data.key, ...(data?.keys ?? [])] });
    setNewName("");
    setCreateOpen(false);
    refreshAll();
    toast.success(`Key “${name}” created.`);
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
      toast.error(result.error.message);
      return;
    }

    set({ keys: (data?.keys ?? []).filter((k) => k.id !== key.id) });
    refreshAll();
    toast.success(`${key.name} revoked. It can no longer authenticate.`);
  }

  // ── States ───────────────────────────────────────────────────────────
  if (loading) return <PanelSkeleton rows={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (noPlan) {
    return (
      <div className="grid gap-4">
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
          API keys are a paid feature. The free tier is chat only — upgrade to
          issue a key and spend the monthly prompt allowance from Claude Code,
          VS Code, or the SDKs.
        </p>
        <PaywallState
          cta={
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={whatsappPlanLink()} target="_blank" rel="noopener noreferrer" />}
            >
              Message us on WhatsApp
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
        lede="Credentials for the OpenAI- and Anthropic-compatible endpoints."
        actions={
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={refreshAll}
              aria-label="Refresh keys"
              disabled={refreshing}
            >
              <RefreshCw className={refreshing ? "animate-spin" : undefined} />
            </Button>
            <Button
              size="sm"
              disabled={atCeiling || creating}
              title={
                atCeiling
                  ? `Your plan allows ${maxKeys} keys — revoke one to free a slot.`
                  : undefined
              }
              onClick={() => setCreateOpen(true)}
            >
              <Plus />
              Create key
            </Button>
          </>
        }
      />

      {slotTone === "watching" || needsAttention(slotTone) ? (
        <p className="rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">
            {atCeiling
              ? `All ${maxKeys} key slots are in use.`
              : `${activeCount} of ${maxKeys} key slots are in use.`}
          </span>{" "}
          {atCeiling
            ? "Revoke a key to free a slot before creating another."
            : "Revoke a key you no longer use to free a slot."}
        </p>
      ) : null}

      {plaintext ? (
        <div className="grid gap-3 rounded-xl border border-warning/40 bg-warning/5 px-4 py-4 sm:px-6">
          <div className="grid gap-1">
            <p className="flex items-center gap-2 text-base font-medium text-foreground">
              <TriangleAlert className="size-4 text-warning" aria-hidden />
              Copy your new key now
            </p>
            <p className="text-sm text-muted-foreground">
              This is the only time the full key will be shown.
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
                  toast.success("Key copied to clipboard.");
                } catch {
                  toast.error("Copy failed — select the key and copy it manually.");
                }
              }}
            >
              <Copy />
              Copy
            </Button>
            <Button variant="ghost" onClick={() => setPlaintext(null)}>
              <Check />
              I stored it
            </Button>
          </div>
        </div>
      ) : null}

      <Panel
        header="Keys"
        description="Active credentials for this account — the full key is shown once, at creation."
        action={
          <div className="grid w-full gap-1.5 sm:w-56">
            <p className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium tabular-nums">
                {activeCount} / {maxKeys ?? "—"}
              </span>
              <span className="text-muted-foreground">
                slots used{plan ? ` on ${plan.name}` : ""}
              </span>
            </p>
            <Progress
              value={slotPct}
              aria-label="Key slots used"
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
              title="No API keys yet"
              body="Create a key to point your OpenAI- or Anthropic-compatible SDK at this gateway. It takes a few seconds."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)} disabled={atCeiling}>
                  <Plus />
                  Create your first key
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
                  <TableHead className="pl-6">Name</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead>Models</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Last used</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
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
                          You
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
                            unknown — the gateway did not report a model list
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(key.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        timeZone: "UTC",
                      })}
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
                              aria-label={`Actions for ${key.name}`}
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
                                toast.success("Key ID copied to clipboard.");
                              } catch {
                                toast.error("Copy failed — select the ID and copy it manually.");
                              }
                            }}
                          >
                            <Copy />
                            Copy key ID
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setRevokeTarget(key)}
                          >
                            <Trash2 />
                            Revoke…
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
            <DialogTitle>Create API key</DialogTitle>
            <DialogDescription>
              The key inherits your plan&apos;s model access and limits.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="key-name">Name</Label>
              <Input
                id="key-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Production"
                maxLength={80}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") void createKey();
                }}
              />
              <p className="text-xs text-muted-foreground">
                Up to 80 characters. Something you will recognize in the usage ledger.
              </p>
            </div>
            <div className="grid gap-2">
              <Label>Models</Label>
              {(plan?.models ?? []).length > 0 ? (
                <div className="flex items-center gap-2 rounded-md border px-3 py-2">
                  <span className="text-sm font-medium">{plan!.models!.join(", ")}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {plan!.models!.length === 1
                      ? "The only model on your plan"
                      : "Allowed by your plan"}
                  </span>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Loading the model list from your plan…
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button
              onClick={() => void createKey()}
              disabled={creating || !newName.trim()}
            >
              <KeyRound />
              {creating ? "Creating…" : "Create key"}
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
            <DialogTitle>Revoke “{revokeTarget?.name}”?</DialogTitle>
            <DialogDescription>
              The gateway deletes the key immediately — calls using it will fail
              with 401. Usage already recorded stays in your ledger. This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">Keep key</Button>} />
            <Button
              variant="destructive"
              disabled={revoking}
              onClick={() => revokeTarget && void revoke(revokeTarget)}
            >
              <Trash2 />
              {revoking ? "Revoking…" : "Revoke key"}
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
  const health = keyHealth(apiKey);
  return (
    <span className="inline-flex items-center gap-2">
      {relativeTime(apiKey.lastUsedAt)}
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
