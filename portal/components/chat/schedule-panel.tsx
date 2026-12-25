"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { Calendar, Play, Plus, Trash } from "@phosphor-icons/react";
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
import { useLocale, useT } from "@/lib/i18n/client";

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
  { labelKey: "chat.schedule.hourly", value: 60 },
  { labelKey: "chat.schedule.every6h", value: 360 },
  { labelKey: "chat.schedule.daily", value: 1440 },
  { labelKey: "chat.schedule.weekly", value: 10080 },
] as const;

function humanInterval(
  minutes: number,
  t: (key: string, vars?: Record<string, string>) => string,
): string {
  switch (minutes) {
    case 60:
      return t("chat.schedule.intervalHour");
    case 360:
      return t("chat.schedule.interval6h");
    case 1440:
      return t("chat.schedule.intervalDay");
    case 10080:
      return t("chat.schedule.intervalWeek");
    case 15:
      return t("chat.schedule.interval15m");
    default:
      return minutes % 60 === 0
        ? t("chat.schedule.intervalHours", { count: String(minutes / 60) })
        : t("chat.schedule.intervalMinutes", { count: String(minutes) });
  }
}

export function SchedulePanel() {
  const t = useT();
  const locale = useLocale();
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
      toast.error(localize(res.error.message));
      return;
    }
    setPrompt("");
    reload();
  }

  async function patch(id: string, body: { enabled?: boolean }) {
    const res = await apiSend(`/api/chat/scheduled/${id}`, { method: "PATCH", body });
    if ("error" in res) {
      toast.error(localize(res.error.message));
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
      toast.error(localize(res.error.message));
      return;
    }
    toast.success(t("chat.schedule.ran"));
    reload();
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    const res = await apiSend(`/api/chat/scheduled/${deleting.id}`, { method: "DELETE" });
    setBusy(false);
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    setDeleting(null);
    reload();
  }

  return (
    <>
      <SettingsSection
        id="schedules"
        title={t("chat.schedule.title")}
        description={t("chat.schedule.description")}
        footer={
          <SettingsFooter
            status={
              schedules.length === 0
                ? t("chat.schedule.none")
                : t(
                    schedules.length === 1 ? "chat.schedule.countOne" : "chat.schedule.countMany",
                    { count: String(schedules.length) },
                  )
            }
          >
            <Button onClick={() => void create()} disabled={!canCreate}>
              <Plus className="size-4" aria-hidden />
              {busy ? t("chat.schedule.creating") : t("chat.schedule.create")}
            </Button>
          </SettingsFooter>
        }
      >
        {/* Create — labelled fields, borderline-inline form (the house shape
            used by MemoryPanel). Not a SettingsRow: three inputs stacked
            read as one small form, not three independent settings. */}
        <div className="grid gap-4 px-5 py-5 sm:px-6">
          <div className="grid gap-1.5">
            <label htmlFor="schedule-prompt" className="text-sm font-medium text-foreground">
              {t("chat.schedule.prompt")}
            </label>
            <Textarea
              id="schedule-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder={t("chat.schedule.promptPlaceholder")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <span className="text-sm font-medium text-foreground">{t("chat.schedule.repeat")}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((preset) => (
                  <Button
                    key={preset.labelKey}
                    type="button"
                    size="xs"
                    variant="toggle"
                    aria-pressed={everyMinutes === preset.value}
                    onClick={() => setEveryMinutes(preset.value)}
                  >
                    {t(preset.labelKey)}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="schedule-minutes" className="text-sm font-medium text-foreground">
                {t("chat.schedule.orEvery")}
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
                  ? t("chat.schedule.runsEvery", {
                      interval: humanInterval(everyMinutes, t),
                    })
                  : t("chat.schedule.minimum", { min: String(MIN_EVERY_MINUTES) })}
              </p>
            </div>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="schedule-model" className="text-sm font-medium text-foreground">
              {t("chat.schedule.model")}
            </label>
            <Select
              items={ALIAS_ORDER.map((a) => ({ value: a, label: ALIAS_META[a].label }))}
              value={alias} onValueChange={(v) => setAlias(v ?? "smart")}>
              <SelectTrigger id="schedule-model" className="w-full sm:max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALIAS_ORDER.map((a) => (
                  <SelectItem key={a} value={a}>
                    {ALIAS_META[a].label} — {t(`chat.alias.${a}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
            <p className="text-sm font-medium text-foreground">{t("chat.schedule.emptyTitle")}</p>
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              {t("chat.schedule.emptyBody")}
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
                      <span>
                        {t("chat.schedule.every", {
                          interval: humanInterval(schedule.everyMinutes, t),
                        })}
                      </span>
                      <span aria-hidden>·</span>
                      <span title={schedule.nextRunAt}>
                        {t("chat.schedule.next", {
                          when: relativeTime(schedule.nextRunAt, locale),
                        })}
                      </span>
                      {failed ? (
                        <>
                          <span aria-hidden>·</span>
                          <span
                            className="text-destructive"
                            title={schedule.lastError ?? t("chat.schedule.lastFailedTitle")}
                          >
                            {t("chat.schedule.lastFailed")}
                          </span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden>·</span>
                          <span title={schedule.lastRunAt ?? undefined}>
                            {t("chat.schedule.lastRun", {
                              when: relativeTime(schedule.lastRunAt, locale),
                            })}
                          </span>
                        </>
                      )}
                      {!schedule.enabled ? (
                        <>
                          <span aria-hidden>·</span>
                          <span>{t("chat.schedule.paused")}</span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Switch
                      checked={schedule.enabled}
                      onCheckedChange={(on) => void patch(schedule.id, { enabled: on })}
                      aria-label={
                        schedule.enabled
                          ? t("chat.schedule.pauseAria")
                          : t("chat.schedule.resumeAria")
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void runNow(schedule)}
                      aria-label={t("chat.schedule.runNowAria")}
                      title={t("chat.schedule.runNowTitle")}
                    >
                      <Play className="size-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setDeleting(schedule)}
                      aria-label={t("chat.schedule.deleteAria")}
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
            <DialogTitle>{t("chat.schedule.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("chat.schedule.deleteDesc")}
            </DialogDescription>
          </DialogHeader>
          {deleting ? (
            <p className="line-clamp-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
              {deleting.title || deleting.prompt}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={busy} />}>
              {t("chat.schedule.cancel")}
            </DialogClose>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={busy}>
              {busy ? t("chat.schedule.deleting") : t("chat.schedule.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
