"use client";

import * as React from "react";
import { Check, ChevronRight, KeyRound, TriangleAlert } from "lucide-react";

import { CodeBlock } from "@/components/docs/code-block";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { plansFor } from "@/components/docs/docs-data";
import { useT } from "@/lib/i18n/client";
import {
  TOOLS,
  TOOL_GROUPS,
  snippetFor,
  type ToolId,
  type ToolGroup,
} from "@/lib/connect/tools";

/**
 * ConnectPicker — three steps, one output.
 *
 * The whole page is a function of two inputs (tool, tier) and one optional
 * one (the customer's key). That is deliberate: competitors who ask for an
 * account before showing a snippet lose the developer who just wants to
 * read the three lines. Everything below is rendered client-side so the
 * snippet updates instantly as the picks change.
 *
 * ALIAS NOTE. The tier list here is the four aliases, and a tier that the
 * visitor's plan does not include is not hidden — the gateway answers 403
 * for it and the docs say so. Hiding it would make the page disagree with
 * `GET /v1/models`.
 */
// DERIVED FROM THE CATALOG, not typed. These pills said "Starter · Pro" —
// the five-tier ladder migration 0061 retired — so this page advertised plans
// that do not exist. `plansFor` reads PLAN_FACTS, the same source /models and
// /pricing use, so the three pages cannot disagree again.
const TIERS = [
  { alias: "fast", blurbKey: "connect.tier.fast.blurb", plans: plansFor("fast") },
  { alias: "smart", blurbKey: "connect.tier.smart.blurb", plans: plansFor("smart") },
  { alias: "frontier", blurbKey: "connect.tier.frontier.blurb", plans: plansFor("frontier") },
  { alias: "fable", blurbKey: "connect.tier.fable.blurb", plans: plansFor("fable") },
] as const;

type Tier = (typeof TIERS)[number]["alias"];

const GROUP_KEYS: Record<ToolGroup, string> = {
  "Coding agents": "connect.group.codingAgents",
  SDKs: "connect.group.sdks",
  "Frameworks & apps": "connect.group.frameworks",
  Raw: "connect.group.raw",
};

export function ConnectPicker({
  initialKey = "",
  signedIn = false,
}: {
  /** Pre-fills the key field when the page is rendered for a signed-in user. */
  initialKey?: string;
  signedIn?: boolean;
}) {
  const t = useT();
  const [tool, setTool] = React.useState<ToolId>("claude-code");
  const [tier, setTier] = React.useState<Tier>("smart");
  const [key, setKey] = React.useState(initialKey);
  const [showKey, setShowKey] = React.useState(false);

  const selected = TOOLS.find((t) => t.id === tool)!;
  const snippet = React.useMemo(() => snippetFor(tool, tier, key.trim()), [tool, tier, key]);
  const hasSecret = key.trim().length > 0;
  const toolKey = (id: string) => id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const trapText = snippet.trap ? t(`connect.trap.${toolKey(tool)}`) : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-12">
      {/* ── Steps ─────────────────────────────────────────────────── */}
      <div className="grid gap-8 lg:sticky lg:top-24 lg:self-start">
        <Step n={1} label={t("connect.step1")}>
          <div className="grid gap-4">
            {TOOL_GROUPS.map((group: ToolGroup) => {
              const items = TOOLS.filter((t) => t.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <p className="mb-2 text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
                    {t(GROUP_KEYS[group])}
                  </p>
                  <div
                    role="group"
                    aria-label={t(GROUP_KEYS[group])}
                    className="flex flex-wrap gap-1.5"
                  >
                    {items.map((t) => (
                      <Button
                        key={t.id}
                        type="button"
                        variant="toggle"
                        size="xs"
                        onClick={() => setTool(t.id)}
                        aria-pressed={tool === t.id}
                        className="rounded-full px-3 py-1.5 text-xs font-medium"
                      >
                        {t.name}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Step>

        <Step n={2} label={t("connect.step2")}>
          <div role="group" aria-label={t("connect.tierGroupAria")} className="grid gap-2">
            {TIERS.map((tierOpt) => (
              <Button
                key={tierOpt.alias}
                type="button"
                variant="toggle"
                onClick={() => setTier(tierOpt.alias)}
                aria-pressed={tier === tierOpt.alias}
                className="h-auto items-start justify-start gap-3 rounded-lg px-3 py-2.5 text-left"
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                    tier === tierOpt.alias
                      ? "border-foreground bg-foreground text-background"
                      : "border-border",
                  )}
                  aria-hidden
                >
                  {tier === tierOpt.alias ? <Check className="size-2.5" /> : null}
                </span>
                <span className="min-w-0">
                  {/*
                    THE PRESSED STATE INVERTS THE BUTTON, so these three
                    colours cannot be static. `variant="toggle"` paints
                    `aria-pressed:bg-foreground` on the button; a child that
                    hardcoded `text-foreground` then rendered foreground on
                    foreground — a measured 1:1, i.e. the selected tier's name
                    and blurb vanished. Composed from the same `tier ===
                    tierOpt.alias` the radio dot already uses, rather than a
                    `group-aria-pressed:` variant: the button carries a NAMED
                    group (`group/button`), which that selector does not match.
                  */}
                  <span
                    className={cn(
                      'block font-mono text-sm font-semibold',
                      tier === tierOpt.alias ? 'text-background' : 'text-foreground',
                    )}
                  >
                    {tierOpt.alias}
                  </span>
                  <span
                    className={cn(
                      'block text-xs leading-snug',
                      tier === tierOpt.alias ? 'text-background/80' : 'text-muted-foreground',
                    )}
                  >
                    {t(tierOpt.blurbKey)}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 block text-[11px]',
                      tier === tierOpt.alias ? 'text-background/70' : 'text-muted-foreground',
                    )}
                  >
                    {tierOpt.plans}
                  </span>
                </span>
              </Button>
            ))}
          </div>
        </Step>

        <Step n={3} label={t("connect.step3")}>
          <label className="grid gap-2">
            <span className="sr-only">{t("connect.keyLabel")}</span>
            <div className="flex gap-2">
              <input
                type={showKey ? "text" : "password"}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="zn-…"
                autoComplete="off"
                spellCheck={false}
                className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-3 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowKey((v) => !v)}
                className="shrink-0"
              >
                {showKey ? t("connect.hide") : t("connect.show")}
              </Button>
            </div>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {signedIn ? t("connect.keyHint.signedIn") : t("connect.keyHint.signedOut")}
            </span>
            {hasSecret ? (
              <span className="flex items-start gap-1.5 rounded-md bg-warning/10 px-2 py-1.5 text-[11px] leading-snug text-foreground">
                <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                {t("connect.secretWarning")}
              </span>
            ) : null}
          </label>
          {!signedIn ? (
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<a href="/sign-up" />}
              className="mt-2 w-full"
            >
              <KeyRound className="size-3.5" aria-hidden />
              {t("connect.createAccount")}
            </Button>
          ) : null}
        </Step>
      </div>

      {/* ── Output ────────────────────────────────────────────────── */}
      <div className="min-w-0">
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
                {t("connect.yourBlock")}
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
                {selected.name} · <span className="font-mono text-base">{tier}</span>
              </h2>
            </div>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t(`connect.tool.${toolKey(selected.id)}`)}
          </p>

          <div className="mt-5 grid gap-3">
            <CodeBlock
              language={snippet.language}
              filename={snippet.filename}
              code={snippet.code}
            />
            {snippet.also ? (
              <CodeBlock
                language={snippet.also.language}
                filename={snippet.also.filename}
                code={snippet.also.code}
              />
            ) : null}
          </div>

          {snippet.trap ? (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2.5">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <p className="text-xs leading-relaxed text-foreground/90">
                <span className="font-medium">{t("connect.trap")}</span>
                {trapText}
              </p>
            </div>
          ) : null}

          <div className="mt-6 border-t border-border pt-5">
            <p className="text-sm font-medium text-foreground">
              {t("connect.prove.title")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t("connect.prove.body1")} <code className="font-mono">200</code> {t("connect.prove.body2")}{" "}
              <code className="font-mono">ok</code> {t("connect.prove.body3")}
            </p>
            <div className="mt-3">
              <CodeBlock language="bash" filename="test.sh" code={snippet.test} />
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Fact label={t("connect.fact.baseUrl")} value="api.zaino-ai.com/v1" />
          <Fact label={t("connect.fact.anthropic")} value="api.zaino-ai.com" />
          <Fact label={t("connect.fact.auth")} value="Bearer zn-…" />
        </div>

        <div className="mt-6 rounded-xl border border-border bg-muted/40 px-4 py-3.5">
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">{t("connect.allowance.strong")}</span>
            {t("connect.allowance.body")}{" "}
            <a
              href="/docs#keys"
              className="font-medium text-foreground underline underline-offset-4"
            >
              {t("connect.allowance.fullLimits")}
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

function Step({
  n,
  label,
  children,
}: {
  n: number;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`connect-step-${n}`}>
      <h2
        id={`connect-step-${n}`}
        className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground"
      >
        <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">
          {n}
        </span>
        {label}
      </h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className="text-[10px] tracking-widest text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 font-mono text-[11px] break-all text-foreground">{value}</p>
    </div>
  );
}
