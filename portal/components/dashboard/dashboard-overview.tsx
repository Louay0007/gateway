"use client";

import Link from "next/link";
import { KeyRound, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { MetricRail } from "@/components/dashboard/metric-rail";
import { StatusStrip } from "@/components/dashboard/status-strip";
import { FreeChatMeter, QuotaPoolMeter } from "@/components/dashboard/quota-meter";
import {
  ErrorState,
  PanelSkeleton,
  PaywallState,
  RefreshingBar,
} from "@/components/dashboard/states";
import { OverviewKeysPanel } from "@/components/dashboard/overview-keys-panel";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { UsageAreaChart } from "@/components/dashboard/usage-area-chart";
import { useApi } from "@/lib/api/use-api";
import { useShellIdentity } from "@/components/dashboard/shell-identity";
import type {
  KeyView,
  UsagePageResponse,
  UsageSeriesResponse,
} from "@/lib/api/types";
import { compact, rangeLabel, usd } from "@/lib/dashboard/format";
import { quotaTone } from "@/lib/dashboard/quota-tone";
import { whatsappPlanLink } from "@/lib/whatsapp";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * /dashboard — the overview, live.
 *
 * THE BUNDLE COMES FROM THE SHELL, NOT A FOURTH FETCH. `/api/subscription`
 * was requested here AND by `ShellIdentityProvider`, so every dashboard load
 * paid for the same query twice and the two copies could disagree mid-flight
 * (one refreshed, one stale). The shell already holds the bundle for the
 * header's spend figure; reading it from context removes a request and makes
 * the header and the page show one number.
 *
 * The key LIST still comes from `GET /api/keys` because the bundle carries
 * only a key COUNT (`keys: {active, max}`) — widening the bundle would make
 * every caller pay for a list they do not render.
 *
 * The chart is fed by `GET /api/usage/summary`, a real server-bucketed,
 * dense series. It used to bucket the first page of ledger rows client-side
 * and label that page's extent a "date range", which could never show more
 * than a page of days and hid quiet days entirely.
 *
 * READING ORDER, top to bottom, is the order a customer asks the questions:
 *
 *   1. "am I about to run out?"   → StatusStrip (one sentence, one action)
 *   2. "what do I do next?"       → GettingStarted (until it is all done)
 *   3. "what are the numbers?"    → MetricRail (one surface, four figures)
 *   4. "where did it go?"         → Traffic chart
 *   5. "what is wired up?"        → keys + recent activity, side by side
 *
 * The five stat cards that used to sit at step 3 are gone. Five bordered
 * boxes with an icon each is the hero-metric template: it spent ~120px and
 * five borders to say four numbers, and orphaned the fifth card on a second
 * row at every desktop width. The rail says the same four numbers on one
 * surface, and the budget bar — which used to be its own card repeating the
 * same two figures — is now the rail's footer.
 */
export function DashboardOverview() {
  const t = useT();
  const locale = useLocale();
  // One bundle for the whole shell (header + page). `refresh()` re-reads it.
  const {
    bundle: shellBundle,
    loading: shellLoading,
    refreshing: shellRefreshing,
    refresh,
  } = useShellIdentity();
  const keysApi = useApi<{ keys: KeyView[] }>("/api/keys");
  const recent = useApi<UsagePageResponse>("/api/usage?page=1&pageSize=8");
  const series = useApi<UsageSeriesResponse>("/api/usage/summary?bucket=day");

  const b = shellBundle;
  const plan = b?.plan ?? null;
  const keys = keysApi.data?.keys ?? [];
  const kind = b?.account.kind;
  const noPlan = kind === "free";
  const dailyChat = b?.account.dailyChat ?? null;

  // Token-only view: blended tokens are the only quota.
  //
  // 0039: ONE POOL. The bundle resolves the plan's shared allowance and how
  // much of it is spent, so the summary reads those two numbers directly
  // instead of summing per-alias budgets — summing was the old split, and
  // it silently assumed every alias was entitled to its own slice.
  const poolTokens = b?.poolTokens ?? null;
  const poolUsed = b?.poolUsedTokens ?? 0;
  const hasBudget = typeof poolTokens === "number" && poolTokens > 0;
  const remainingTokens = hasBudget ? Math.max(0, poolTokens - poolUsed) : null;
  const periodEnd = b?.subscription?.currentPeriodEnd ?? b?.period.end ?? null;
  const periodStart = b?.period.start ?? b?.subscription?.currentPeriodStart ?? null;
  const periodEndLabel = periodEnd
    ? new Date(periodEnd).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US", {
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      })
    : "—";

  if (shellLoading || keysApi.loading) return <PanelSkeleton rows={4} />;
  if (keysApi.error) return <ErrorState error={keysApi.error} onRetry={keysApi.reload} />;
  if (!b) return null;

  // A free account has one number that matters and one way to get more.
  if (noPlan) {
    return (
      <>
        <RefreshingBar show={shellRefreshing} />
        <PageHeader
          size="console"
          lede={t("dash.overview.freeLede")}
          actions={
            <Button size="sm" nativeButton={false} render={<Link href="/chat" />}>
              {t("dash.overview.openChat")}
            </Button>
          }
        />
        {dailyChat ? <FreeChatMeter used={dailyChat.used} limit={dailyChat.limit} /> : null}
        <PaywallState
          cta={
            <Button
              size="sm"
              nativeButton={false}
              render={<a href={whatsappPlanLink()} target="_blank" rel="noopener noreferrer" />}
            >
              {t("dash.overview.whatsapp")}
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      <RefreshingBar show={shellRefreshing || keysApi.refreshing} />

      <PageHeader
        size="console"
        lede={t("dash.overview.lede")}
        actions={
          <>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={refresh}
              aria-label={t("dash.overview.refresh")}
              disabled={shellRefreshing}
            >
              <RefreshCw className={shellRefreshing ? "animate-spin" : undefined} />
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link href="/dashboard/keys" />}
            >
              <KeyRound />
              {t("dash.overview.manageKeys")}
            </Button>
          </>
        }
      />

      {/* Only when something needs doing: a healthy account reads the same
          answer off the meter below, and saying it twice buries the warning
          on the day there is one. */}
      {!["healthy", "unlimited"].includes(quotaTone(b.promptsUsed ?? 0, b.promptLimit)) ? (
        <StatusStrip
          promptLimit={b.promptLimit}
          promptsUsed={b.promptsUsed}
          poolTokens={b.poolTokens}
          poolUsedTokens={b.poolUsedTokens}
          periodStart={b.period.start ?? b.subscription?.currentPeriodStart ?? null}
          periodEnd={b.subscription?.currentPeriodEnd ?? b.period.end}
          kind={kind}
        />
      ) : null}

      {/* Checklist first: a new account's job is a next step, not a
          dashboard reading zero. It renders nothing once complete. */}
      {plan ? (
        <GettingStarted
          hasPlan
          trial={{
            active: kind === "trial",
            daysRemaining: trialDaysLeft(b?.subscription?.currentPeriodEnd ?? null),
            allowance: b.promptLimit
              ? t("dash.overview.promptsAllowance", { count: String(b.promptLimit) })
              : null,
          }}
          keyCount={keys.filter((k) => !k.revokedAt).length}
          hasAnyRequest={(recent.data?.rows?.length ?? 0) > 0}
        />
      ) : null}

      <MetricRail
        items={[
          // Prompts, the only quota, are the meter in the footer.
          {
            label: t("dash.overview.requests"),
            value: (b.usage.requests ?? 0).toLocaleString(locale === "fr" ? "fr-FR" : "en-US"),
            hint: t("dash.overview.thisPeriod"),
          },
          // Spend, not allowance. Reported so a developer can see what the
          // month costs, and explicitly not a wall.
          {
            label: t("dash.overview.tokensUsed"),
            value: compact(poolUsed),
            hint: t("dash.overview.tokensSplit", {
              input: compact(b.usage.inputTokens),
              output: compact(b.usage.outputTokens),
            }),
            tone: "default",
          },
          {
            label: t("dash.overview.cost"),
            value: usd(b.usage.costCustomerUsd),
            hint: t("dash.overview.thisPeriod"),
          },
        ]}
        footer={
          plan ? (
            <div className="grid gap-3">
              <QuotaPoolMeter
                kind={kind}
                promptLimit={b.promptLimit}
                promptsUsed={b.promptsUsed}
                poolTokens={b.poolTokens}
                poolUsedTokens={b.poolUsedTokens}
              />
              <p className="text-xs text-muted-foreground">
                {b.subscription?.cancelAtPeriodEnd
                  ? t("dash.overview.accessUntil")
                  : t("dash.overview.resets")}{" "}
                {periodEndLabel} · {plan.name}
              </p>
            </div>
          ) : null
        }
      />

      <UsageAreaChart
        points={series.data?.points ?? []}
        bucket={series.data?.bucket ?? "day"}
        rangeLabel={rangeLabel(series.data?.from, series.data?.to, locale)}
        emptyNote={t("dash.overview.chartEmpty")}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <OverviewKeysPanel
          keys={keys}
          planName={plan?.name ?? t("dash.overview.yourPlan")}
          maxKeys={plan?.maxKeys ?? keys.length}
        />
        <RecentActivity rows={recent.data?.rows ?? []} keys={keys} />
      </div>

    </>
  );
}

/**
 * Whole days remaining until an ISO instant, or null when unknown.
 *
 * Rounded UP: a trial ending in 4 hours reads "1 day left", not "0", because
 * "0 days left" while the thing still works is alarming and wrong.
 */
function trialDaysLeft(iso: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.ceil(ms / 86_400_000));
}
