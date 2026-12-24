"use client";

import Link from "next/link";

import { whatsappPlanLink } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useT } from "@/lib/i18n/client";

/**
 * GettingStarted — the onboarding checklist on /dashboard.
 *
 * WHY IT EARNS ITS SPACE. "First 200 response" is the only activation event
 * that predicts revenue, and until now nothing in the product knew whether a
 * new account had reached it. A customer who signed up, minted a key and
 * never sent a request looked identical to one who was happily using the
 * gateway — on a dashboard that showed two stat cards and no next step.
 *
 * STATE-DRIVEN, NOT DISMISSIBLE. Each row is computed from real data
 * (`keys`, `recent` usage rows), so it cannot be ticked off without the
 * thing actually happening, and it cannot become a stale "you're done" that
 * hides a broken onboarding. When every row is done the whole card
 * disappears — it is an onboarding surface, not a permanent panel.
 *
 * The steps are ordered by dependency, not by ease: you cannot send a
 * request without a key, and you cannot make a key without a plan.
 */
export interface GettingStartedProps {
  /** A live plan exists (active, trialing, past_due…). */
  hasPlan: boolean;
  /** The plan is a trial, so the copy can name the allowance. */
  trial: { active: boolean; daysRemaining: number | null; allowance: string | null };
  /** Number of non-revoked keys on the org. */
  keyCount: number;
  /** Whether any gateway call has ever been recorded for this org. */
  hasAnyRequest: boolean;
}

export function GettingStarted({
  hasPlan,
  trial,
  keyCount,
  hasAnyRequest,
}: GettingStartedProps) {
  const t = useT();
  const steps = [
    {
      label: t("shell.start.account"),
      done: true,
      hint: null,
      href: null,
      cta: null,
    },
    {
      label: hasPlan
        ? trial.active && trial.daysRemaining != null
          ? t(
              trial.daysRemaining === 1
                ? "shell.start.trialActive"
                : "shell.start.trialActivePlural",
              {
                allowance: trial.allowance ?? t("shell.start.yourAllowance"),
                days: String(trial.daysRemaining),
              },
            )
          : t("shell.start.planActive")
        : t("shell.start.choosePlan"),
      done: hasPlan,
      hint: hasPlan ? null : t("shell.start.planHint"),
      href: hasPlan ? null : whatsappPlanLink(),
      cta: hasPlan ? null : t("shell.start.whatsapp"),
    },
    {
      label: t("shell.start.createKey"),
      done: keyCount > 0,
      hint: keyCount > 0 ? null : t("shell.start.createKeyHint"),
      href: keyCount > 0 ? null : "/dashboard/keys",
      cta: keyCount > 0 ? null : t("shell.start.createKeyCta"),
    },
    {
      label: t("shell.start.firstRequest"),
      done: hasAnyRequest,
      hint: hasAnyRequest ? null : t("shell.start.firstRequestHint"),
      href: hasAnyRequest ? null : "/connect",
      cta: hasAnyRequest ? null : t("shell.start.openConnect"),
    },
  ];

  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;

  const pct = Math.round((done / steps.length) * 100);

  return (
    <section
      aria-labelledby="getting-started-title"
      className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
    >
      <div className="grid gap-3 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="getting-started-title"
            className="text-base font-medium text-foreground"
          >
            {t("shell.start.title")}
          </h2>
          <p className="text-xs tabular-nums text-muted-foreground">
            {t("shell.start.done", { done: String(done), total: String(steps.length) })}
          </p>
        </div>
        <Progress
          value={pct}
          size="sm"
          aria-label={t("shell.start.aria", {
            done: String(done),
            total: String(steps.length),
          })}
        />
      </div>

      {/* Only what is left to do: the bar already counts what is done. */}
      <ol className="divide-y border-t">
        {steps.filter((s) => !s.done).map((s) => (
          <li key={s.label} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 sm:px-6">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{s.label}</span>
              {s.hint ? (
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {s.hint}
                </span>
              ) : null}
            </span>
            {s.href && s.cta ? (
              s.href.startsWith("http") ? (
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={
                    <a href={s.href} target="_blank" rel="noopener noreferrer" />
                  }
                >
                  {s.cta}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={s.href} />}
                >
                  {s.cta}
                </Button>
              )
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
