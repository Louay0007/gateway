/**
 * The words the status strip says, derived from one bundle.
 *
 * WHY THIS IS NOT INSIDE THE COMPONENT. The strip's whole value is that a
 * customer reads one sentence and knows whether they are in trouble. That
 * sentence is logic — thresholds, pluralisation, dates, the difference
 * between "resets" and "paused until renewal" — and logic hidden inside a
 * client component can only be checked by rendering it. Kept pure, every
 * tone is asserted in `dashboard-status-copy.test.ts` with no DOM, no
 * network and no fixtures beyond a bundle-shaped object.
 *
 * THE QUOTA IS PROMPTS (0061), NOT TOKENS. `promptLimit`/`promptsUsed` are
 * what the gateway walls on — `lib/billing/service.ts` states plainly that
 * "NOTHING is ever 'tokens'-exhausted now". A strip that reads token spend
 * therefore tells a customer they are out while the gateway still serves
 * them, or tells them they are fine one prompt from a 403. Both are worse
 * than no strip at all. Tokens are accepted here only as a reporting line;
 * they never decide the tone, headline or CTA.
 */
import { quotaPercent, quotaTone, type QuotaTone } from "@/lib/dashboard/quota-tone";
import { getDictionary } from "@/lib/i18n/dictionaries";

/** Prompts are small counts — never abbreviated to "1.2k" like tokens. */
const promptsFormat = (value: number): string =>
  new Intl.NumberFormat("en-US").format(value);

export type StatusTranslator = (key: string, vars?: Record<string, string>) => string;

const defaultT: StatusTranslator = (key, vars) => {
  const raw = getDictionary("en")[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
};

export interface StatusCopyInput {
  /** THE QUOTA. Null = this plan has no prompt wall (unlimited). */
  promptLimit: number | null | undefined;
  promptsUsed: number | null | undefined;
  /** Reporting only — never decides the tone. */
  poolTokens?: number | null | undefined;
  poolUsedTokens?: number;
  /** Period end, already formatted for display ("15 December") or null. */
  resets: string | null;
  /** Days left at the current average rate, or null when unknowable. */
  daysLeft: number | null;
  noPlan?: boolean;
  /** Paid prompts meter the API only; a trial's are shared with chat. */
  kind?: "paid" | "trial" | "free" | "cut";
  /** Translator for the reader's locale; defaults to English. */
  t?: StatusTranslator;
}

export interface StatusCopy {
  tone: QuotaTone;
  percent: number;
  headline: string;
  detail: string | null;
  cta: { label: string; href: string } | null;
}

export function statusCopy({
  promptLimit,
  promptsUsed,
  poolTokens: _poolTokens,
  poolUsedTokens: _poolUsedTokens,
  resets,
  daysLeft,
  noPlan = false,
  kind,
  t = defaultT,
}: StatusCopyInput): StatusCopy {
  const noun =
    kind === "paid"
      ? t("shell.status.nounPaid")
      : kind === "trial"
        ? t("shell.status.nounTrial")
        : t("shell.status.nounDefault");
  const used = Math.max(0, promptsUsed ?? 0);
  const tone: QuotaTone = noPlan ? "blocked" : quotaTone(used, promptLimit);
  const percent = quotaPercent(used, promptLimit);
  const limit =
    typeof promptLimit === "number" && Number.isFinite(promptLimit) && promptLimit > 0
      ? promptLimit
      : null;
  const remaining = limit !== null ? Math.max(0, limit - used) : null;

  let headline: string;
  let detail: string | null;

  if (noPlan) {
    headline = t("shell.status.noPlanHeadline");
    detail = t("shell.status.noPlanDetail");
  } else if (tone === "unlimited") {
    headline = t("shell.status.unlimitedHeadline");
    detail = resets ? t("shell.status.periodEnds", { date: resets }) : null;
  } else if (tone === "blocked") {
    headline = t("shell.status.outOf", { noun });
    const until = resets
      ? t("shell.status.untilRenewalOn", { date: resets })
      : t("shell.status.untilRenewal");
    detail =
      kind === "paid"
        ? t("shell.status.pausedPaid", { until })
        : kind === "trial"
          ? t("shell.status.pausedTrial")
          : t("shell.status.pausedAll", { until });
  } else if (tone === "warning" || tone === "watching") {
    headline = t("shell.status.usedLeft", {
      percent: String(percent),
      remaining: promptsFormat(remaining ?? 0),
      noun,
    });
    detail =
      daysLeft !== null && daysLeft > 0
        ? t(daysLeft === 1 ? "shell.status.daysLeft" : "shell.status.daysLeftPlural", {
            days: String(daysLeft),
          })
        : resets
          ? t("shell.status.resets", { date: resets })
          : null;
  } else {
    headline = t("shell.status.leftOf", {
      remaining: promptsFormat(remaining ?? 0),
      limit: promptsFormat(limit ?? 0),
      noun,
    });
    detail = resets ? t("shell.status.resets", { date: resets }) : null;
  }

  const cta =
    tone === "blocked" || tone === "warning" || noPlan
      ? { label: t("shell.status.upgrade"), href: "/dashboard/billing" }
      : tone === "watching"
        ? { label: t("shell.status.addPrompts"), href: "/dashboard/billing" }
        : null;

  return { tone, percent, headline, detail, cta };
}
