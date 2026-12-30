"use client";

import * as React from "react";
import { whatsappPlanLink } from "@/lib/whatsapp";
import Link from "next/link";

import type { ModelOption } from "@/components/chat/model-picker";
import { aliasMeta } from "@/components/chat/aliases";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { quotaPercent } from "@/lib/chat/quota";
import { usdPrecise } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

/**
 * What THIS conversation has cost, summed over its assistant turns.
 *
 * Computed by the caller from the transcript rather than fetched: the
 * per-turn counts are already on every message the view holds, so a second
 * request would return numbers the page could already see.
 */
export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  turns: number;
}

/**
 * The meter, resolved to one of three kinds (0066).
 *
 *   free   "23 of 30 messages left today" — resets at midnight Tunis.
 *   paid   "482 of 1,000 API prompts left this period" — chat is unlimited.
 *   trial  the same prompt meter, labelled as the trial's shared allowance.
 *   tokens the legacy pinned pre-0061 pool, kept so those rows still show
 *          a number rather than a blank footer.
 *
 * ONE struct, computed here, so the bar, the glance and the dialog all read
 * the same quantity — the bug that made this component worth extracting.
 */
interface Meter {
  kind: "free" | "prompts" | "tokens" | "unlimited";
  used: number;
  limit: number;
  /** 0–100, how much of the allowance is spent. */
  percent: number;
  remaining: number;
  label: string;
  /** The short tabular figure in the glance button. */
  glance: string;
  /** One sentence naming the meter for aria and the tooltip. */
  summary: string;
}

export function resolveMeter({
  option,
  kind,
  dailyChat,
  promptLimit,
  promptsUsed,
  resetsAt,
  t,
}: {
  option?: ModelOption;
  kind: "paid" | "trial" | "free" | "cut";
  dailyChat?: { used: number; limit: number } | null;
  promptLimit?: number | null;
  promptsUsed?: number | null;
  resetsAt?: string | null;
  t: (key: string, vars?: Record<string, string>) => string;
}): Meter | null {
  // FREE — the daily message counter is the wall.
  if (kind === "free" && dailyChat && dailyChat.limit > 0) {
    const { used, limit } = dailyChat;
    const percent = Math.min(100, Math.round((used / limit) * 100));
    const remaining = Math.max(0, limit - used);
    const model = option ? aliasMeta(option.alias).label : t("chat.quota.freeModel");
    return {
      kind: "free",
      used,
      limit,
      percent,
      remaining,
      label: t("chat.quota.freeToday", { model }),
      glance: `${remaining}/${limit}`,
      summary:
        remaining === 0
          ? t("chat.quota.noFreeLeft")
          : t("chat.quota.freeLeft", {
              remaining: String(remaining),
              limit: String(limit),
            }),
    };
  }

  // PAID — chat is unlimited, so there is no chat meter to show. The prompt
  // allowance meters API keys only; printing it here (993/1000) reads as a
  // chat limit, which is exactly what it is not. The dialog still shows
  // this conversation's own usage, and the API count lives on the billing
  // page, where it belongs.
  if (kind === "paid") {
    return {
      kind: "unlimited",
      used: 0,
      limit: 0,
      percent: 0,
      remaining: 0,
      label: t("chat.quota.unlimitedChat"),
      glance: t("chat.quota.unlimitedChat"),
      summary: t("chat.quota.unlimitedSummary"),
    };
  }

  // TRIAL — the prompt meter, labelled as the trial's shared allowance.
  // A trial's prompts are shared by chat and API, so unlike a paid plan
  // the counter here really is a chat limit.
  if (kind === "trial" && promptLimit && promptLimit > 0) {
    const used = Math.max(0, promptsUsed ?? 0);
    const percent = Math.min(100, Math.round((used / promptLimit) * 100));
    const remaining = Math.max(0, promptLimit - used);
    const resets = resetsAt ? ` ${t("chat.quota.trialEnds", { date: resetsAt })}` : "";
    return {
      kind: "prompts",
      used,
      limit: promptLimit,
      percent,
      remaining,
      label: t("chat.quota.trialLabel"),
      glance: `${remaining}/${promptLimit}`,
      summary: t("chat.quota.trialSummary", {
        remaining: String(remaining),
        limit: String(promptLimit),
        resets,
      }),
    };
  }

  // LEGACY — a pinned pre-0061 token pool. Only these rows reach here.
  if (option) {
    const percent = quotaPercent(option.tokenLimit, option.remainingTokens);
    if (percent !== null) {
      const exhausted = (option.remainingTokens ?? 0) <= 0;
      const label = aliasMeta(option.alias).label;
      const resets = resetsAt ? t("chat.quota.tokenResets", { date: resetsAt }) : "";
      return {
        kind: "tokens",
        used: (option.tokenLimit ?? 0) - (option.remainingTokens ?? 0),
        limit: option.tokenLimit ?? 0,
        percent,
        remaining: Math.max(0, option.remainingTokens ?? 0),
        label: t("chat.quota.tokenLabel", { label }),
        glance: exhausted ? t("chat.quota.empty") : `${percent}%`,
        summary: exhausted
          ? t("chat.quota.tokenEmpty", { label, resets })
          : t("chat.quota.tokenSummary", { percent: String(percent), label, resets }),
      };
    }
  }

  return null;
}

/**
 * QuotaHint — the composer's budget meter, and the dialog behind it.
 *
 * SINCE 0066 THERE ARE FOUR METERS, and only one applies to a given
 * account: the free tier's DAILY message count, a paid plan's UNLIMITED
 * chat (no meter - the prompt allowance counts API keys only), a trial's
 * shared prompt count, or a legacy token pool for a pinned pre-0061
 * subscription. Resolving which one belongs here, rather than in the
 * caller, keeps the glance, the bar and the dialog reading one number.
 */
export function QuotaHint({
  option,
  resetsAt,
  usage,
  kind = "paid",
  dailyChat = null,
  promptLimit = null,
  promptsUsed = null,
  className,
}: {
  option?: ModelOption;
  /** Pre-formatted window end (Tunis). Folds into the tooltip. */
  resetsAt?: string | null;
  /** This conversation's own tally. */
  usage?: ChatUsage;
  kind?: "paid" | "trial" | "free" | "cut";
  dailyChat?: { used: number; limit: number } | null;
  promptLimit?: number | null;
  promptsUsed?: number | null;
  className?: string;
}) {
  const t = useT();
  const meter = resolveMeter({ option, kind, dailyChat, promptLimit, promptsUsed, resetsAt, t });
  if (!meter) return null;

  const isFree = meter.kind === "free";
  const exhausted = meter.remaining <= 0;
  const tone =
    exhausted || meter.percent >= 95 ? "critical" : meter.percent >= 80 ? "warn" : "calm";

  const title = isFree
    ? t("chat.quota.messagesToday")
    : meter.kind === "unlimited"
      ? t("chat.quota.unlimitedChat")
      : meter.kind === "prompts"
        ? t("chat.quota.trialPrompts")
        : t("chat.quota.tokens");

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            // A number that changes every turn must not interrupt a screen
            // reader mid-sentence, so the live region stays off and the
            // button's own name carries the reading on demand.
            aria-label={t("chat.quota.usageAria", { summary: meter.summary })}
            title={title}
            className={cn(
              "h-7 shrink-0 gap-2 px-1.5 py-0.5 text-[12px] whitespace-nowrap text-muted-foreground/80",
              className,
            )}
          >
            <span className="flex items-center gap-[2px]" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                // Filled proportionally, so the meter reads at a glance
                // without a track line competing with the composer border.
                <span
                  key={i}
                  className={cn(
                    "block h-[11px] w-[3px] rounded-full transition-colors duration-300",
                    meter.percent >= (i + 1) * 20
                      ? tone === "critical"
                        ? "bg-destructive"
                        : tone === "warn"
                          ? "bg-warning"
                          : "bg-foreground/50"
                      : "bg-foreground/15",
                  )}
                />
              ))}
            </span>
            <span className="tabular-nums">{meter.glance}</span>
          </Button>
        }
      />

      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-1">
          <h3 className="text-[12px] font-medium text-muted-foreground/70">{t("chat.quota.thisChat")}</h3>
          {usage && usage.turns > 0 ? (
            <>
              <p className="text-[1.7rem] leading-tight font-medium tabular-nums">
                {formatTokens(usage.inputTokens + usage.outputTokens)}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {t("chat.quota.usageLine", {
                  input: formatTokens(usage.inputTokens),
                  output: formatTokens(usage.outputTokens),
                  cost: usdPrecise(usage.costUsd),
                })}
              </p>
              <p className="text-[12px] leading-relaxed text-muted-foreground/70">
                {t("chat.quota.rawTokensNote")}
              </p>
            </>
          ) : (
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              {t("chat.quota.nothingAnswered")}
            </p>
          )}
        </div>

        <div className="h-px bg-(--chat-hairline)" role="presentation" />

        {meter.kind === "unlimited" ? (
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {t("chat.quota.unlimitedNote")}
          </p>
        ) : (
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[12px] font-medium text-muted-foreground/70">{meter.label}</h3>
            <span className="text-[12px] tabular-nums text-muted-foreground">
              {exhausted ? t("chat.quota.empty") : `${meter.percent}%`}
            </span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={meter.percent}
            aria-label={t("chat.quota.percentUsed", {
              label: meter.label,
              percent: String(meter.percent),
            })}
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500",
                tone === "critical" ? "bg-destructive" : tone === "warn" ? "bg-warning" : "bg-foreground/50",
              )}
              style={{ width: `${meter.percent}%` }}
            />
          </div>
          <p className="flex items-baseline justify-between gap-3 text-[13px] text-muted-foreground">
            <span className="tabular-nums">
              {exhausted
                ? resetsAt
                  ? t("chat.quota.nothingLeftResets", { date: resetsAt })
                  : t("chat.quota.nothingLeft")
                : t("chat.quota.leftOf", {
                    remaining: formatCompact(meter.remaining),
                    limit: formatCompact(meter.limit),
                  })}
            </span>
            {resetsAt && !exhausted ? (
              <span className="shrink-0 text-muted-foreground/70">
                {isFree
                  ? t("chat.quota.resetsMidnight")
                  : t("chat.quota.resets", { date: resetsAt })}
              </span>
            ) : null}
          </p>
        </div>
        )}

        {/* The "what this number is" line, by meter kind. Without it the
            free daily count and the trial prompt count look like the same
            figure with different denominators. */}
        <p className="text-[12px] leading-relaxed text-muted-foreground/60">
          {isFree
            ? t("chat.quota.freeTierNote")
            : meter.kind === "prompts"
              ? t("chat.quota.trialNote")
              : meter.kind === "unlimited"
                ? t("chat.quota.unlimitedNote")
                : t("chat.quota.legacyNote")}
        </p>

        {isFree ? (
          <a
            href={whatsappPlanLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[13px] text-foreground/80 underline underline-offset-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("chat.quota.getPlanWhatsapp")}
          </a>
        ) : (
          <Link
            href="/dashboard/billing"
            className="text-[13px] text-foreground/80 underline underline-offset-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("chat.quota.planAndUsage")}
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** 980 → "980", 12_480 → "12,480", 1_240_000 → "1.24M". */
export function formatTokens(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const v = Math.max(0, Math.round(n));
  if (v < 1_000) return String(v);
  if (v < 1_000_000) return v.toLocaleString("en-US");
  return `${(v / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
}

/**
 * Both sides of "620,000 left of 1M" go through this one, so the two
 * numbers never render on different scales.
 */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < 1_000) return String(Math.round(n));
  if (n < 1_000_000) return `${Math.round(n / 1_000)}k`;
  return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
}
