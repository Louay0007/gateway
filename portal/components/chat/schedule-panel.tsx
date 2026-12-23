"use client";

import * as React from "react";
import { Calendar, Clock, Play, Plus, Trash } from "@phosphor-icons/react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  SettingsFooter,
  SettingsSection,
} from "@/components/settings/settings-section";
import { ErrorState, PanelSkeleton } from "@/components/dashboard/states";
import { apiSend, useApi } from "@/lib/api/use-api";
import { relativeTime } from "@/lib/dashboard/format";
import { ALIAS_META, ALIAS_ORDER, aliasMeta } from "@/components/chat/aliases";
import { cn } from "@/lib/utils";

/**
 * SchedulePanel — recurring prompts, the screen the backend never had.
 *
 * The table, the CRUD routes, the runner and the `run_schedules` job all
 * shipped before this card existed. So this is UI plus one route (run-now);
 * every decision below is about not inventing a second way to do what the
 * backend already does.
 *
 * METERED BY DESIGN. A schedule is an automatic way to spend a customer's
 * tokens, so the copy states the cost model and every write hits the same
 * wall a manual turn does — the route refuses an alias the plan does not
 * include with the exact paywall sentence, and this card surfaces it.
 *
 * INTERVAL IS PRESETS + A FIELD. The backend takes `everyMinutes` only; a
 * cron or natural-language parser would be a new validation surface for no
 * gain. Four presets cover the real cases and the field takes the rest,
 * clamped to the same 15-minute floor the route enforces.
 */
interface Schedule {
  id: string;
  title: string;
  prompt: string;
  alias: string;
  everyMinutes: number;
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string;
  lastStatus: string | null;
  lastError: string | null;
  conversationId: string | null;
  createdAt: string;
}

const MIN_EVERY_MINUTES = 15;
const MAX_EVERY_MINUTES = 60 * 24 * 30;

/** The four intervals worth one click. Values are `everyMinutes`. */
const PRESETS = [
  { label: "Hourly", value: 60 },
  { label: "Every 6h", value: 360 },
  { label: "Daily", value: 1440 },
  { label: "Weekly", value: 10080 },
] as const;

function humanInterval(minutes: number): string {
  switch (minutes) {
    case 60:
      return "hour";
    case 360:
      return "6 hours";
    case 1440:
      return "day";
    case 10080:
      return "week";
    case 15:
      return "15 minutes";
    default:
      return minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} minutes`;
  }
}

export function SchedulePanel() {
  const { data, loading, error, reload } = useApi<{ schedules: Schedule[] }>(
    "/api/chat/scheduled",
  );

  const [prompt, setPrompt] = React.useState("");
  const [alias, setAlias] = React.useState<string>("smart");
  const [everyMinutes, setEveryMinutes] = React.useState<number>(1440);
  const [busy, setBusy] = React.useState(false);
  const [deleting, setDeleting] = React.useState<Schedule | null>(null);

  const schedules = data?.schedules ?? [];
  const canCreate = prompt.trim().length > 0 && !busy;

  if (loading && !data) return <PanelSkeleton rows={2} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  async function create() {
    if (!canCreate) return;
    setBusy(true);
    const res = await apiSend<{ id: string | null }>("/api/chat/scheduled", {
      method: "POST",
      body: {
        prompt: prompt.trim(),
        alias,
        everyMinutes: Math.min(Math.max(everyMinutes, MIN_EVERY_MINUTES), MAX_EVERY_MINUTES),
      },
    });
    setBusy(false);
    if ("error" in res) {
      // The wall's own words (402 "choose a plan", 403 "that model is not on
      // your plan") are deliberately forwarded; do not replace them.
      toast.error(res.error.message);
      return;
    }
    setPrompt("");
    reload();
  }

  async function patch(id: string, body: { enabled?: boolean }) {
    const res = await apiSend(`/api/chat/scheduled/${id}`, { method: "PATCH", body });
    if ("error" in res) {
      toast.error(res.error.message);
      reload();
      return;
    }
    reload();
  }

  async function runNow(schedule: Schedule) {
    const res = await apiSend<{ ran: true }>(`/api/chat/scheduled/${schedule.id}/run`, {
      method: "POST",
    });
    if ("error" in res) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Ran — open the conversation to see the answer.");
    reload();
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    const res = await apiSend(`/api/chat/scheduled/${deleting.id}`, { method: "DELETE" });
    setBusy(false);
    if ("error" in res) {
      toast.error(res.error.message);
      return;
    }
    setDeleting(null);
    reload();
  }

  return (
    <>
      <SettingsSection
        id="schedules"
        icon={<Clock />}
        title="Scheduled prompts"
        description="Run a prompt on an interval and append the answer to its own conversation. Every run is a real, metered turn — it spends this plan's token pool, with no one watching."
        footer={
          <SettingsFooter
            status={
              schedules.length === 0
                ? "No schedules yet."
                : `${schedules.length} schedule${schedules.length === 1 ? "" : "s"}. Each run is metered against this plan.`
            }
          >
            <span className="text-xs text-muted-foreground">
              Interval is at least {MIN_EVERY_MINUTES} minutes.
            </span>
          </SettingsFooter>
        }
      >
        {/* Create — labelled fields, borderline-inline form (the house shape
            used by MemoryPanel). Not a SettingsRow: three inputs stacked
            read as one small form, not three independent settings. */}
        <div className="grid gap-4 px-5 py-5 sm:px-6">
          <div className="grid gap-1.5">
            <label htmlFor="schedule-prompt" className="text-sm font-medium text-foreground">
              Prompt
            </label>
            <Textarea
              id="schedule-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="Summarise today's Hacker News front page"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <span className="text-sm font-medium text-foreground">Repeat</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    size="xs"
                    variant="toggle"
                    aria-pressed={everyMinutes === preset.value}
                    onClick={() => setEveryMinutes(preset.value)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="schedule-minutes" className="text-sm font-medium text-foreground">
                Or every N minutes
              </label>
              <Input
                id="schedule-minutes"
                type="number"
                min={MIN_EVERY_MINUTES}
                max={MAX_EVERY_MINUTES}
                inputMode="numeric"
                value={everyMinutes}
                onChange={(e) => setEveryMinutes(Number(e.target.value))}
                className="max-w-40 tabular-nums"
              />
              <p className="text-xs text-muted-foreground">
                {everyMinutes >= MIN_EVERY_MINUTES
                  ? `Runs every ${humanInterval(everyMinutes)}.`
                  : `Minimum ${MIN_EVERY_MINUTES} minutes.`}
              </p>
            </div>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="schedule-model" className="text-sm font-medium text-foreground">
              Model
            </label>
            <Select value={alias} onValueChange={(v) => setAlias(v ?? "smart")}>
              <SelectTrigger id="schedule-model" className="w-full sm:max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALIAS_ORDER.map((a) => (
                  <SelectItem key={a} value={a}>
                    {ALIAS_META[a].label} — {ALIAS_META[a].blurb}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end border-t border-border pt-4">
            <Button size="sm" onClick={() => void create()} disabled={!canCreate}>
              <Plus className="size-4" aria-hidden />
              {busy ? "Creating…" : "Create schedule"}
            </Button>
          </div>
        </div>

        {!loading && schedules.length === 0 ? (
          // Inline empty, not `FirstUseState`: that renders its own bordered
          // card, and a card inside this section is a nested box the settings
          // grammar forbids. Same tone as MemoryPanel's "nothing yet" row.
          <div className="grid justify-items-center gap-2 border-t border-border px-5 py-10 text-center sm:px-6">
            <span
              className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground"
              aria-hidden
            >
              <Calendar className="size-5" />
            </span>
            <p className="text-sm font-medium text-foreground">No schedules yet</p>
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              Create one above and it runs on the interval you choose, appending a
              fresh answer to its own conversation.
            </p>
          </div>
        ) : null}

        {schedules.length > 0 ? (
          <ul className="grid border-t border-border">
            {schedules.map((schedule) => {
              const failed = schedule.lastStatus === "error";
              return (
                <li
                  key={schedule.id}
                  className="flex items-start gap-3 border-b border-border px-5 py-3.5 last:border-b-0 sm:px-6"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm leading-relaxed text-foreground">
                      {schedule.title || schedule.prompt}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                      <Badge variant="secondary" className="h-4 px-1.5 text-[11px]">
                        {aliasMeta(schedule.alias).label}
                      </Badge>
                      <span>Every {humanInterval(schedule.everyMinutes)}</span>
                      <span aria-hidden>·</span>
                      <span title={schedule.nextRunAt}>Next {relativeTime(schedule.nextRunAt)}</span>
                      {failed ? (
                        <>
                          <span aria-hidden>·</span>
                          <span
                            className="text-destructive"
                            title={schedule.lastError ?? "The last run failed."}
                          >
                            Last run failed
                          </span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden>·</span>
                          <span title={schedule.lastRunAt ?? undefined}>
                            Last run {relativeTime(schedule.lastRunAt)}
                          </span>
                        </>
                      )}
                      {!schedule.enabled ? (
                        <>
                          <span aria-hidden>·</span>
                          <span>Paused</span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Switch
                      checked={schedule.enabled}
                      onCheckedChange={(on) => void patch(schedule.id, { enabled: on })}
                      aria-label={schedule.enabled ? "Pause this schedule" : "Resume this schedule"}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void runNow(schedule)}
                      aria-label="Run this schedule now"
                      title="Run now"
                    >
                      <Play className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setDeleting(schedule)}
                      aria-label="Delete this schedule"
                      className={cn("text-muted-foreground hover:text-destructive")}
                    >
                      <Trash className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </SettingsSection>

      {/* Delete confirm — the house Dialog, never window.confirm, because a
          schedule is a standing automatic spend and losing it by a stray
          click is worth a beat of friction. */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this schedule?</DialogTitle>
            <DialogDescription>
              The prompt stops running. Answers it already wrote stay in their
              conversation — this removes the schedule, not the transcript.
            </DialogDescription>
          </DialogHeader>
          {deleting ? (
            <p className="line-clamp-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
              {deleting.title || deleting.prompt}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={busy} />}>
              Cancel
            </DialogClose>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={busy}>
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
