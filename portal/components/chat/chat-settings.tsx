"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  AffixInput,
  SettingsFooter,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section";
import { ErrorState, PanelSkeleton } from "@/components/dashboard/states";
import { useApi, apiSend } from "@/lib/api/use-api";
import type { GenerationSettings } from "@/lib/chat/preset";
import { useT } from "@/lib/i18n/client";

/* Short enough to read whole in the trigger: the row's hint already explains
   what auto does and what the levels mean. */
const CODING_STYLES = [
  { value: "auto", labelKey: "chat.settings.codingAuto" },
  { value: "lite", labelKey: "chat.settings.codingLite" },
  { value: "full", labelKey: "chat.settings.codingFull" },
  { value: "ultra", labelKey: "chat.settings.codingUltra" },
  { value: "off", labelKey: "chat.settings.codingOff" },
] as const;

/**
 * ChatSettings — the GLOBAL generation preset (scope '').
 *
 * One scope, not three. The per-alias and per-conversation layers exist in
 * the data model (0027) and are read by the route, but exposing three
 * editors for values that are almost always set once is a settings page
 * that answers a question nobody asked. Global covers the real want ("be
 * terse", "use a lower temperature") and per-chat overrides can land later
 * without a migration.
 *
 * Saving writes through PUT /api/chat/presets, and the route merges the
 * layers on every turn — so this is not cosmetic: the next message uses it.
 *
 * IT LIVES ON THE AI TAB, NOT PROFILE. Behaviour lives on AI; account
 * details live on Profile.
 */
export function ChatSettings() {
  const t = useT();
  const { data, loading, error, reload } = useApi<{
    presets: Record<string, GenerationSettings>;
  }>("/api/chat/presets");
  const [prompt, setPrompt] = React.useState("");
  const [temperature, setTemperature] = React.useState("");
  // `auto` is the UI's word for "no stored value": the server then decides
  // by turn shape. It is NOT a server value — sending it would be rejected
  // by the schema, so it is stripped before save.
  const [codingStyle, setCodingStyle] = React.useState<
    NonNullable<GenerationSettings["codingStyle"]> | "auto"
  >("auto");
  const [saving, setSaving] = React.useState(false);
  const [touched, setTouched] = React.useState(false);

  const current = data?.presets?.[""] ?? {};

  // Seed the form once, then leave the user's edits alone: re-seeding on
  // every reload would overwrite what they are typing.
  const seeded = React.useRef(false);
  React.useEffect(() => {
    if (seeded.current || loading || !data) return;
    seeded.current = true;
    setPrompt(current.systemPrompt ?? "");
    setTemperature(current.temperature === undefined ? "" : String(current.temperature));
    setCodingStyle(current.codingStyle ?? "auto");
  }, [current, data, loading]);

  async function save() {
    const parsed = temperature.trim() === "" ? undefined : Number(temperature);
    if (parsed !== undefined && (!Number.isFinite(parsed) || parsed < 0 || parsed > 2)) {
      toast.error(t("chat.settings.temperatureError"));
      return;
    }

    setSaving(true);
    const res = await apiSend<{ presets: Record<string, GenerationSettings> }>(
      "/api/chat/presets",
      {
        method: "PUT",
        body: {
          scope: "",
          settings: {
            ...(prompt.trim() ? { systemPrompt: prompt.trim() } : {}),
            ...(parsed !== undefined ? { temperature: parsed } : {}),
            ...(codingStyle !== "auto" ? { codingStyle } : {}),
          },
        },
      },
    );
    setSaving(false);

    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    setTouched(false);
    toast.success(t("chat.settings.saved"));
    reload();
  }

  if (loading) return <PanelSkeleton rows={3} />;
  // Without this a failed read left the card as a skeleton forever.
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <SettingsSection
      id="chat-defaults"
      title={t("chat.settings.title")}
      description={t("chat.settings.description")}
      footer={
        <SettingsFooter
          status={touched ? t("chat.settings.unsaved") : t("chat.settings.appliesNext")}
        >
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? t("chat.settings.saving") : t("chat.settings.saveDefaults")}
          </Button>
        </SettingsFooter>
      }
    >
      <SettingsRow
        label={t("chat.settings.extraInstructions")}
        htmlFor="chat-system-prompt"
        align="start"
        hint={t("chat.settings.extraHint", { count: String(prompt.length) })}
      >
        <Textarea
          id="chat-system-prompt"
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setTouched(true);
          }}
          rows={4}
          maxLength={8000}
          placeholder={t("chat.settings.extraPlaceholder")}
        />
      </SettingsRow>

      <SettingsRow
        label={t("chat.settings.temperature")}
        htmlFor="chat-temperature"
        hint={t("chat.settings.temperatureHint")}
      >
        <AffixInput
          className="w-40"
          affix={<span aria-hidden>0–2</span>}
          id="chat-temperature"
          inputMode="decimal"
          value={temperature}
          onChange={(e) => {
            setTemperature(e.target.value);
            setTouched(true);
          }}
          placeholder={t("chat.settings.temperaturePlaceholder")}
        />
      </SettingsRow>

      {/* ── Zaino AI settings ──────────────────────────────────────
          Worded and named for the customer, never for the ruleset we
          vendored. The internal module keeps the upstream name because
          its provenance matters to whoever maintains it; a customer
          reading their own settings sees only our product. */}
      <SettingsRow
        label={t("chat.settings.zainoAi")}
        htmlFor="chat-coding-style"
        hint={t("chat.settings.zainoAiHint")}
      >
        <Select
          items={CODING_STYLES.map((s) => ({ value: s.value, label: t(s.labelKey) }))}
          value={codingStyle}
          // The primitive can clear to `null`; an empty value means the
          // same thing as auto here — fall back to the server's decision
          // rather than storing nothing and rendering a blank trigger.
          onValueChange={(v) => {
            setCodingStyle(v ?? "auto");
            setTouched(true);
          }}
        >
          <SelectTrigger id="chat-coding-style" className="w-full sm:max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CODING_STYLES.map((style) => (
              <SelectItem key={style.value} value={style.value}>
                {t(style.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>
    </SettingsSection>
  );
}
