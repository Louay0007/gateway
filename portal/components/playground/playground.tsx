"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { ImagePlus, Play, Square, RotateCcw, KeyRound, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { drainFrames, parseFrame, type PlaygroundUsage } from "@/lib/playground/parse";
import { useT } from "@/lib/i18n/client";

/**
 * Playground — one prompt, one streamed answer, and the REAL cost of it.
 *
 * THE KEY IS THE POINT. There is no anonymous mode and no demo key: the
 * visitor pastes their own `zn-` value, the request goes to /api/playground
 * as that key, and the usage block that comes back is the gateway's own
 * number for a call that landed in the same ledger the dashboard reads.
 * A playground that estimated cost would be a marketing widget; this one is
 * the meter, demonstrated.
 *
 * The key is held in React state only — never localStorage, never a cookie.
 * A visitor who reloads must paste it again, which is the correct trade for
 * not leaving a live secret in a browser profile.
 */

const TIERS = [
  { alias: "fast", noteKey: "playground.tier.fast" },
  { alias: "smart", noteKey: "playground.tier.smart" },
  { alias: "frontier", noteKey: "playground.tier.frontier" },
  { alias: "fable", noteKey: "playground.tier.fable" },
] as const;

type Tier = (typeof TIERS)[number]["alias"];

export function Playground({ signedIn = false }: { signedIn?: boolean }) {
  const t = useT();
  const [key, setKey] = React.useState("");
  const [tier, setTier] = React.useState<Tier>("smart");
  const [prompt, setPrompt] = React.useState("");
  const [system, setSystem] = React.useState("");
  const [temperature, setTemperature] = React.useState(1);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [image, setImage] = React.useState<string | null>(null);

  const [answer, setAnswer] = React.useState("");
  const [usage, setUsage] = React.useState<PlaygroundUsage | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [streaming, setStreaming] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const imageInputRef = React.useRef<HTMLInputElement | null>(null);

  const canRun = key.trim().length > 0 && prompt.trim().length > 0 && !streaming;

  async function run() {
    if (!canRun) return;
    setStreaming(true);
    setAnswer("");
    setUsage(null);
    setError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/playground", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key.trim()}`,
        },
        body: JSON.stringify({
          alias: tier,
          prompt: prompt.trim(),
          ...(system.trim() ? { system: system.trim() } : {}),
          ...(temperature !== 1 ? { temperature } : {}),
          ...(image ? { image } : {}),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        // Every pre-stream failure is the JSON envelope, including the
        // wall's 403 and a bad key's 401. Surface the gateway's own words
        // — they are the only actionable part.
        const body = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setError(localize(body?.error?.message) ?? t("playground.error.requestFailed", { status: String(res.status) }));
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setError(t("playground.error.noStream"));
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const { payloads, rest } = drainFrames(buffer);
        buffer = rest;

        for (const payload of payloads) {
          const ev = parseFrame(payload);
          if (!ev) continue;
          if (ev.kind === "delta") {
            text += ev.text;
            // Batched by the browser's own paint cycle: setting state per
            // token would re-render faster than the screen refreshes.
            setAnswer(text);
          } else if (ev.kind === "usage") {
            setUsage(ev.usage);
          } else if (ev.kind === "error") {
            setError(ev.message);
          }
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        // Stopping is not a failure; keep whatever streamed.
        return;
      }
      setError(e instanceof Error ? e.message : t("playground.error.network"));
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  function reset() {
    setAnswer("");
    setUsage(null);
    setError(null);
    setImage(null);
  }

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(t("playground.error.notImage"));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(t("playground.error.imageTooBig"));
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error(t("playground.error.readFile")));
      fr.readAsDataURL(file);
    });
    setImage(dataUrl);
    setError(null);
  }

  return (
    <div className="grid gap-6">
      {/* ── Key ──────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <label className="grid gap-2">
          <span className="flex items-center gap-2 text-sm font-medium text-foreground">
            <KeyRound className="size-4" aria-hidden />
            {t("playground.keyLabel")}
          </span>
          <div className="flex gap-2">
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="zn-…"
              autoComplete="off"
              spellCheck={false}
              className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-3 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            {signedIn ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<a href="/dashboard/keys" />}
                className="shrink-0"
              >
                {t("playground.myKeys")}
              </Button>
            ) : null}
          </div>
          <span className="text-xs leading-relaxed text-muted-foreground">
            {t("playground.keyHint")}{" "}
            {signedIn ? null : (
              <>
                {t("playground.noKey")}{" "}
                <a href="/sign-up" className="font-medium text-foreground underline underline-offset-4">
                  {t("playground.createAccount")}
                </a>
                .
              </>
            )}
          </span>
        </label>
      </div>

      {/* ── Controls ─────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
        <div>
          <p className="mb-2 text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            {t("playground.tierLabel")}
          </p>
          <div role="group" aria-label={t("playground.tierGroupAria")} className="flex flex-wrap gap-1.5">
            {TIERS.map((tierOpt) => (
              <Button
                key={tierOpt.alias}
                type="button"
                variant="toggle"
                size="xs"
                onClick={() => setTier(tierOpt.alias)}
                aria-pressed={tier === tierOpt.alias}
                title={t(tierOpt.noteKey)}
                className="rounded-full px-3 py-1.5 font-mono text-xs font-medium"
              >
                {tierOpt.alias}
              </Button>
            ))}
          </div>
        </div>

        <div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="mb-2 px-0 text-[11px] font-semibold tracking-widest text-muted-foreground uppercase"
          >
            {showAdvanced ? t("playground.advanced.hide") : t("playground.advanced.show")}{t("playground.advanced.suffix")}
          </Button>
          {showAdvanced ? (
            <div className="grid gap-3">
              <label className="grid gap-1.5">
                <span className="text-xs font-medium text-foreground">{t("playground.systemPrompt")}</span>
                <textarea
                  value={system}
                  onChange={(e) => setSystem(e.target.value)}
                  rows={2}
                  placeholder={t("playground.systemPromptPlaceholder")}
                  className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="flex items-center justify-between text-xs font-medium text-foreground">
                  {t("playground.temperature")}
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {temperature.toFixed(1)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="w-full accent-foreground"
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Prompt ───────────────────────────────────────────────── */}
      <div className="rounded-xl border border-border bg-card">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void run();
            }
          }}
          rows={4}
          placeholder={t("playground.promptPlaceholder")}
          className="w-full resize-y rounded-t-xl bg-transparent px-4 py-3 text-sm outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
          <div className="flex items-center gap-2">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void onPickImage(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => imageInputRef.current?.click()}
            >
              <ImagePlus className="size-4" aria-hidden />
              {image ? t("playground.imageAttached") : t("playground.attachImage")}
            </Button>
            {image ? (
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={() => setImage(null)}
                className="text-xs text-muted-foreground"
              >
                {t("playground.remove")}
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {answer || usage ? (
              <Button type="button" variant="ghost" size="sm" onClick={reset}>
                <RotateCcw className="size-4" aria-hidden />
                {t("playground.clear")}
              </Button>
            ) : null}
            {streaming ? (
              <Button type="button" variant="outline" size="sm" onClick={stop}>
                <Square className="size-3.5" aria-hidden />
                {t("playground.stop")}
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={() => void run()} disabled={!canRun}>
                <Play className="size-3.5" aria-hidden />
                {t("playground.run")}
              </Button>
            )}
          </div>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <p className="text-sm leading-relaxed text-foreground">{localize(error)}</p>
        </div>
      ) : null}

      {/* ── Answer ───────────────────────────────────────────────── */}
      {answer || streaming ? (
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <p className="mb-2 text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            {t("playground.answer")} <span className="font-mono">{tier}</span>
          </p>
          <div className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
            {answer || <span className="text-muted-foreground">{t("playground.thinking")}</span>}
            {streaming ? (
              <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground align-middle" />
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ── Usage ────────────────────────────────────────────────── */}
      {usage ? (
        <div className="grid gap-3 sm:grid-cols-4">
          <Metric label={t("playground.metric.inputTokens")} value={usage.inputTokens?.toLocaleString() ?? "—"} />
          <Metric label={t("playground.metric.outputTokens")} value={usage.outputTokens?.toLocaleString() ?? "—"} />
          <Metric
            label={t("playground.metric.cost")}
            value={usage.costUsd != null ? `$${usage.costUsd.toFixed(6)}` : "—"}
            emphasis
          />
          <Metric
            label={t("playground.metric.latency")}
            value={usage.latencyMs != null ? `${(usage.latencyMs / 1000).toFixed(2)}s` : "—"}
          />
        </div>
      ) : null}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("playground.footer")}
      </p>
    </div>
  );
}

function Metric({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className="text-[10px] tracking-widest text-muted-foreground uppercase">{label}</p>
      <p
        className={cn(
          "mt-1 font-mono text-sm tabular-nums",
          emphasis ? "font-semibold text-foreground" : "text-foreground/90",
        )}
      >
        {value}
      </p>
    </div>
  );
}
