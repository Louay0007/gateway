"use client";

import * as React from "react";
import { Bell, BellSlash } from "@phosphor-icons/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import {
  SettingsFooter,
  SettingsRow,
  SettingsSection,
  SettingsToggleRow,
} from "@/components/settings/settings-section";
import { apiSend, useApi } from "@/lib/api/use-api";
import { ErrorState, PanelSkeleton } from "@/components/dashboard/states";
import { cn } from "@/lib/utils";

/**
 * NotificationsCard — the customer's own quota warnings.
 *
 * WHY THIS TAB EXISTS. Before 0051 the only way to learn a pool was
 * exhausted was a request returning "Out of tokens for this period". The
 * first warning was the failure. These switches are what make the warning
 * arrive first.
 *
 * THE DEFAULTS ARE THE FEATURE. `GET` answers the defaults when no row
 * exists, so a customer who never opens this tab still gets the 80/95
 * mails. This form therefore starts from what the job will actually do,
 * not from an empty state that implies "nothing is configured".
 *
 * NOT A TOGGLE FOR EVERYTHING. `channel: none` is the single off switch;
 * the two booleans are independent because "warn me before I run out" and
 * "tell me about one odd call" are different requests.
 *
 * THE SETTINGS STAY VISIBLE WHEN OFF. The old version unmounted every
 * control the moment email was disabled and replaced them with one sentence,
 * which meant a customer could not see what they were turning back on —
 * and the thresholds they had set were unrecoverable without toggling email
 * first. They now render disabled, with the state of each one readable.
 */
interface AlertPrefs {
  thresholds: number[];
  channel: "email" | "none";
  onExhausted: boolean;
  onAnomaly: boolean;
}

/**
 * The two threshold sets worth a click.
 *
 * `normalizeThresholds` and the job itself use 80/95; `early` exists because
 * the honest answer to "warn me sooner" was previously "work out the syntax
 * and type it". Both are well inside the 1..100 the route accepts.
 */
const THRESHOLD_PRESETS = [
  { label: "80% and 95%", value: [80, 95] },
  { label: "Early — 50% and 75%", value: [50, 75] },
] as const;

export function NotificationsCard() {
  const prefs = useApi<AlertPrefs>("/api/notifications");
  const [thresholds, setThresholds] = React.useState<string>("80, 95");
  const [saving, setSaving] = React.useState(false);

  // Seed the text field once the server answers. `useEffect` on the data,
  // not on every render, so typing is never overwritten mid-edit.
  React.useEffect(() => {
    if (prefs.data) setThresholds(prefs.data.thresholds.join(", "));
  }, [prefs.data]);

  if (prefs.loading && !prefs.data) return <PanelSkeleton rows={3} />;
  if (prefs.error) return <ErrorState error={prefs.error} onRetry={prefs.reload} />;
  if (!prefs.data) return null;

  const enabled = prefs.data.channel === "email";

  async function save(patch: Partial<AlertPrefs>): Promise<boolean> {
    setSaving(true);
    // Optimistic, then server-confirmed: a switch that does nothing until a
    // round trip feels broken on a slow connection.
    prefs.set({ ...prefs.data!, ...patch });
    const res = await apiSend<{ ok: true }>("/api/notifications", {
      method: "PATCH",
      body: patch,
    });
    setSaving(false);
    if ("error" in res) {
      toast.error(res.error.message);
      prefs.reload();
      return false;
    }
    prefs.reload();
    return true;
  }

  async function saveThresholds(next: number[] | readonly number[] | string) {
    const parsed =
      typeof next === "string"
        ? next
            .split(",")
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 100)
        : next.filter((n) => Number.isInteger(n) && n >= 1 && n <= 100);

    if (parsed.length === 0) {
      toast.error("Enter at least one percentage between 1 and 100.");
      return;
    }
    const clean = [...new Set(parsed)].sort((a, b) => a - b);
    setThresholds(clean.join(", "));
    // `save` already toasts the failure. Only report success on the truth
    // value, or a rejected PATCH shows "couldn't save" and "Saved." together.
    if (await save({ thresholds: clean })) toast.success("Saved.");
  }

  return (
    <SettingsSection
      id="notifications"
      icon={<Bell />}
      title="Quota notifications"
      description="Email yourself before the pool runs out, rather than finding out from a failed request. One mail per threshold per billing period, sent to your account address."
      footer={
        <SettingsFooter
          status={
            enabled
              ? `Email is on. You will be warned at ${prefs.data.thresholds.join("%, ")}% of your plan, and again if the pool is spent.`
              : "Email is off. You will only learn about an empty pool from a failed request."
          }
        >
          <span className="text-xs text-muted-foreground">
            {saving ? "Saving…" : "Changes save as you flip them."}
          </span>
        </SettingsFooter>
      }
    >
      <SettingsToggleRow
        id="notify-email"
        label="Email me about my quota"
        description="One mail per threshold per billing period, sent to your account address. This is the master switch — turning it off keeps your choices below."
        checked={enabled}
        disabled={saving}
        onCheckedChange={(on) => save({ channel: on ? "email" : "none" })}
      />

      <SettingsRow
        label="Warning thresholds"
        htmlFor="notify-thresholds"
        align="start"
        className={cn(!enabled && "opacity-60")}
        hint="Percentages, 1 to 100. The dashboard paints its meters with the same values, so the mail and the bar never disagree."
      >
        <div className="grid gap-2">
          {/* Presets, then the field. The field alone asked a customer to
              know the format ("80, 95") and to type a number the product
              already ships as a default — the two most common values are
              now one click, and the field is for anything else. */}
          <div className="flex flex-wrap items-center gap-1.5">
            {THRESHOLD_PRESETS.map((preset) => {
              const sorted = [...prefs.data!.thresholds].sort((a, b) => a - b);
              const active =
                preset.value.length === sorted.length &&
                preset.value.every((v, i) => v === sorted[i]);
              return (
                <Button
                  key={preset.label}
                  type="button"
                  size="xs"
                  variant="toggle"
                  aria-pressed={active}
                  disabled={!enabled || saving}
                  onClick={() => void saveThresholds(preset.value)}
                >
                  {preset.label}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <InputGroup className="h-8 w-36 flex-row items-center rounded-lg">
              <Input
                id="notify-thresholds"
                value={thresholds}
                onChange={(e) => setThresholds(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void saveThresholds(thresholds);
                }}
                placeholder="80, 95"
                inputMode="numeric"
                disabled={!enabled}
                className="h-7 min-w-0 border-0 bg-transparent px-2.5 shadow-none focus-visible:ring-0"
              />
              <InputGroupAddon
                align="end"
                className="shrink-0 pr-2.5 pb-0"
              >
                <span className="text-xs text-muted-foreground" aria-hidden>
                  %
                </span>
              </InputGroupAddon>
            </InputGroup>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void saveThresholds(thresholds)}
              disabled={!enabled || saving}
            >
              Save thresholds
            </Button>
          </div>
        </div>
      </SettingsRow>

      <SettingsToggleRow
        id="notify-exhausted"
        label="Tell me when the pool is spent"
        description="Every model pauses at that point; this is the mail that says when it resumes."
        checked={prefs.data.onExhausted}
        disabled={!enabled || saving}
        onCheckedChange={(on) => save({ onExhausted: on })}
      />

      <SettingsToggleRow
        id="notify-anomaly"
        label="Tell me about unusual calls"
        description="A single request far larger than your daily average. Off by default — it is a signal, not a warning."
        checked={prefs.data.onAnomaly}
        disabled={!enabled || saving}
        onCheckedChange={(on) => save({ onAnomaly: on })}
      />

      {!enabled ? (
        <p className="flex items-start gap-2 border-b-0 px-4 py-3 text-xs text-muted-foreground sm:px-5">
          <BellSlash className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Choices above are kept. Turn email back on and they apply again — nothing
          is reset.
        </p>
      ) : null}
    </SettingsSection>
  );
}
