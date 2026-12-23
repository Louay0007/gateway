"use client";

import * as React from "react";
import { SlidersHorizontal } from "@phosphor-icons/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  SettingsFooter,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section";
import { ErrorState, PanelSkeleton } from "@/components/dashboard/states";
import { useApi, apiSend } from "@/lib/api/use-api";
import type { GenerationSettings } from "@/lib/chat/preset";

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
      toast.error("Temperature must be between 0 and 2.");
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
      toast.error(res.error.message);
      return;
    }
    setTouched(false);
    toast.success("Chat defaults saved.");
    reload();
  }

  if (loading) return <PanelSkeleton rows={3} />;
  // Without this a failed read left the card as a skeleton forever.
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <SettingsSection
      id="chat-defaults"
      icon={<SlidersHorizontal />}
      title="Chat defaults"
      description="Applied to every conversation. The server adds this as a system instruction — it is never something your browser can be tricked into changing for one message."
      footer={
        <SettingsFooter
          status={touched ? "Unsaved changes." : "Applies from your next message."}
        >
          <Button size="sm" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save defaults"}
          </Button>
        </SettingsFooter>
      }
    >
      <SettingsRow
        label="Extra instructions"
        htmlFor="chat-system-prompt"
        align="start"
        hint={`${prompt.length} of 8000 characters. Added after your Custom instructions, so it can narrow them but not contradict them.`}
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
          placeholder="Be concise. Prefer code over prose."
        />
      </SettingsRow>

      <SettingsRow
        label="Temperature"
        htmlFor="chat-temperature"
        hint="0 is predictable, 2 is varied. Empty uses the plan default."
      >
        <InputGroup className="h-8 w-36 flex-row items-center rounded-lg">
          <Input
            id="chat-temperature"
            inputMode="decimal"
            value={temperature}
            onChange={(e) => {
              setTemperature(e.target.value);
              setTouched(true);
            }}
            placeholder="default"
            className="h-7 min-w-0 border-0 bg-transparent px-2.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <InputGroupAddon align="end" className="shrink-0 pr-2.5 pb-0">
            <span className="text-xs text-muted-foreground" aria-hidden>
              0–2
            </span>
          </InputGroupAddon>
        </InputGroup>
      </SettingsRow>

      {/* ── Zaino AI settings ──────────────────────────────────────
          Worded and named for the customer, never for the ruleset we
          vendored. The internal module keeps the upstream name because
          its provenance matters to whoever maintains it; a customer
          reading their own settings sees only our product. */}
      <SettingsRow
        label="Zaino AI settings"
        htmlFor="chat-coding-style"
        hint="Zaino AI writes the smallest code that fully solves the task — no unused options, no extra layers. On auto it applies only to coding requests, never to ordinary writing."
      >
        <Select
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
            {/* Short enough to read whole in the trigger: the row's hint
                already explains what auto does and what the levels mean. */}
            <SelectItem value="auto">Auto (recommended)</SelectItem>
            <SelectItem value="lite">All replies: light</SelectItem>
            <SelectItem value="full">All replies: standard</SelectItem>
            <SelectItem value="ultra">All replies: strictest</SelectItem>
            <SelectItem value="off">Off</SelectItem>
          </SelectContent>
        </Select>
      </SettingsRow>
    </SettingsSection>
  );
}
