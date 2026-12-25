"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { ArrowsClockwise, Wallet, Warning } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApiError } from "@/lib/api/use-api";
import { useT } from "@/lib/i18n/client";

/**
 * The states every live panel needs.
 *
 * This exists because the Iron Law — no component is done until its empty,
 * loading, error and partial states exist — is what wiring real data
 * turned from a slogan into four components. Mock data has exactly one
 * state, so a mock-only UI looks finished and a live one collapses on
 * contact with an account that has spent nothing.
 *
 * The three empties are genuinely different and are NOT collapsed:
 * first-use ("you have none yet — do this"), no-results ("nothing matched
 * — clear the filter"), and cleared ("nothing needs you"). Copy that
 * treats them as one is the most common shortcut in generated UI.
 */

export function PanelSkeleton({ rows = 3 }: { rows?: number }) {
  const t = useT();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t("common.loadingAria")}
      className="grid gap-3 rounded-xl border border-border bg-card p-6"
    >
      <span className="sr-only">{t("common.loading")}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/**
 * A failure the user can act on.
 *
 * Copy follows what/why/what-now, and never exposes a status code. A
 * non-recoverable error offers the nearest useful destination instead of
 * a Retry button that would fail identically.
 */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: ApiError;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useT();
  return (
    <div
      role="alert"
      className={`grid gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-8 text-center ${className ?? ""}`}
    >
      <Warning className="mx-auto size-5 text-destructive" aria-hidden />
      <div>
        <p className="text-sm font-medium text-foreground">
          {t("shell.states.loadError")}
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          {localize(error.message)}
        </p>
      </div>
      {error.recoverable && onRetry ? (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" onClick={onRetry}>
            <ArrowsClockwise />
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** First use: explain the feature and give the one action that starts it. */
export function FirstUseState({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <EmptyState
      variant="first-use"
      title={title}
      body={body}
      action={action}
      className={className}
    />
  );
}

/** No results: echo what was searched, and offer to clear it. */
export function NoResultsState({
  what,
  onClear,
}: {
  what: string;
  onClear?: () => void;
}) {
  const t = useT();
  return (
    <EmptyState
      variant="no-results"
      title={t("shell.states.noResultsTitle", { what })}
      body={t("shell.states.noResultsBody")}
      action={
        onClear ? (
          <Button variant="outline" size="sm" onClick={onClear}>
            {t("shell.states.clearFilters")}
          </Button>
        ) : null
      }
    />
  );
}

/**
 * The paywall.
 *
 * `no_subscription` is a normal state, not an error: a brand-new account
 * owns an org and a team and has no plan yet (lib/billing). Rendering that
 * as "no usage this period" would be a lie — the key creation endpoint is
 * answering `payment_required`, so the reason has to be stated and the
 * route out has to be on this page.
 */
export function PaywallState({ cta }: { cta?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="grid gap-3 rounded-xl border border-primary/30 bg-primary/5 px-6 py-10 text-center">
      <Wallet className="mx-auto size-5 text-primary" aria-hidden />
      <div>
        <p className="text-sm font-medium text-foreground">
          {t("shell.states.paywallTitle")}
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          {t("shell.states.paywallBody")}
        </p>
      </div>
      {cta ? <div className="flex justify-center pt-1">{cta}</div> : null}
    </div>
  );
}

/**
 * The "refreshing, data still on screen" cue.
 *
 * A 2px rule pinned to the top of the window: it takes no place in the page's
 * column, so it adds no gap and nothing moves when a refresh starts.
 */
export function RefreshingBar({ show }: { show: boolean }) {
  const t = useT();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!show}
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden"
    >
      <span className="sr-only">{show ? t("shell.states.updating") : ""}</span>
      <span
        className={`absolute inset-0 rounded-full bg-primary transition-opacity duration-200 ${
          show ? "animate-pulse opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
