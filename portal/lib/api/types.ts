import type { PlanState, PlanSummary } from "@/lib/billing/state";
import type { KeyView } from "@/lib/keys/types";
import type { UsageRowView } from "@/lib/billing/service";

/**
 * The shapes the dashboard's client components receive.
 *
 * Declared HERE rather than imported from each route so a contract change
 * breaks the build once, in one file, instead of producing a component
 * that silently reads a field the server renamed. Each mirrors the route
 * that produces it:
 *
 *   SubscriptionBundle ← GET  /api/subscription   (lib/billing/service.ts)
 *   UsagePageResponse  ← GET  /api/usage         (UsageRowView, above)
 *   OrgListItem        ← GET  /api/orgs
 *   KeyView            ← GET  /api/keys          (lib/keys/types.ts)
 *
 * `subscriptionBundle` builds its usage numbers from the LEDGER, not the
 * rollup cache (PLATFORM §8.2) — the rollup is a chart accelerator, never
 * the source of a number a customer is shown.
 */

/**
 * Your own profile — GET /api/profile. Self-scoped: the id comes from the
 * session, so there is no user id in the shape at all.
 */
export interface ProfileView {
  name: string;
  email: string;
  /** ISO-8601, or null while the address is unverified. */
  emailVerifiedAt: string | null;
  /** Data URL, or null while unset (the UI falls back to initials). */
  image: string | null;
  /** ISO-8601. */
  createdAt: string;
}

export interface SubscriptionBundle {
  state: PlanState;
  plan: PlanSummary | null;
  subscription: {
    /** The subscription id. */
    id: string;
    status: string;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  entitlement: {
    status: string;
    syncedAt: string | null;
    lastError: string | null;
  } | null;
  period: { start: string; end: string };
  usage: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    costUpstreamUsd: number;
    costCustomerUsd: number;
  };
  /** Blended tokens used per alias in the window — the spend breakdown. */
  tokensByModel: Record<string, number>;
  /**
   * The plan's SHARED allowance and what of it is spent (0039).
   *
   * One pool, spendable on any alias the plan unlocks, so these are the only
   * two figures that describe what is left. `poolTokens` null = unlimited.
   */
  poolTokens: number | null;
  poolUsedTokens: number;
  /** Daily blended-token cap (0043). Null = no daily limit. */
  dailyTokenCap: number | null;
  /** Blended tokens used since Tunis midnight. */
  dailyUsedTokens: number;
  /** Which aliases are out of tokens. Uniform under one pool. */
  exhaustedByModel: Record<string, 'tokens' | null>;
  /**
   * THE QUOTA. Human messages used this period, and the plan's allowance.
   * `promptLimit` null = no prompt wall (a pinned pre-0061 row or an
   * unpriced tier) and the UI must say "unlimited" rather than inventing a
   * denominator.
   *
   * The token figures above are reporting only — they no longer block a
   * customer, so no screen may present them as a quota to run out of.
   */
  promptsUsed: number | null;
  promptLimit: number | null;
  /** Pay-as-you-go top-ups granted this period (0077), newest first. */
  topups: { id: string; prompts: number; priceTndMillimes: number; expiresAt: string }[];
  /** Which allowance applies; `dailyChat` is set on the free tier only. */
  account: {
    kind: "paid" | "trial" | "free" | "cut";
    dailyChat: { used: number; limit: number } | null;
  };
  limits: PlanSummary | null;
  keys: { active: number; max: number | null };
}

export interface UsagePageResponse {
  rows: UsageRowView[];
  total: number;
  page: number;
  pageSize: number;
  /** Aggregates over the same filter as `rows`. */
  totals: {
    requests: number;
    prompts: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    /** Blended tokens — the quota unit (input + output + cache writes + reads). */
    blendedTokens: number;
    costCustomerUsd: number;
    costUpstreamUsd: number;
  };
}

export type UsageBucket = "day" | "hour";

export interface UsageSeriesPoint {
  /** Bucket start, ISO-8601 UTC. */
  bucket: string;
  requests: number;
  prompts: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  /** Blended tokens — the quota unit (input + output + cache writes + reads). */
  blendedTokens: number;
  costCustomerUsd: number;
  costUpstreamUsd: number;
}

/** `GET /api/usage/summary` — a dense, server-bucketed series. */
export interface UsageSeriesResponse {
  bucket: UsageBucket;
  from: string;
  to: string;
  /** One point per bucket in [from, to]; zero where there was no traffic. */
  points: UsageSeriesPoint[];
  totals: UsagePageResponse["totals"];
}

/** One row of `GET /api/usage/by-model` — true aggregates, not a page. */
export interface UsageByModelResponse {
  rows: {
    model: string;
    requests: number;
    blendedTokens: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    costCustomerUsd: number;
  }[];
  /** Sum of `requests` across every model row. */
  total: number;
}

export interface OrgListItem {
  id: string;
  name: string;
  slug: string;
  status: string;
  role: string;
}

export interface PublicPlan extends PlanSummary {
  public?: boolean;
  sortOrder?: number;
}

/**
 * One row of `GET /api/billing/payments`: a recorded plan activation.
 *
 * Payment is arranged over WhatsApp, so no self-serve charge amount is stored.
 */
export interface PaymentHistoryItem {
  id: string;
  /** How the activation was recorded ('manual' for WhatsApp/staff, historical rows may say 'card'). */
  rail: string;
  planCode: string | null;
  planName: string;
  /** TND millimes when recorded; null for manual WhatsApp activations. */
  amountMillimes: number | null;
  /** Same figure, formatted ("58.900"). Null when no amount was stored. */
  amount: string | null;
  /** USD cents the plan was priced from, when recorded. */
  usdAmountCents: number | null;
  status: string;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  /** Legacy deadline field; null for WhatsApp activations. */
  expiresAt: string | null;
  rejectReason: string | null;
  flaggedReview: boolean;
}

export interface PaymentHistoryResponse {
  payments: PaymentHistoryItem[];
}

/**
 * One issued invoice, as `GET /api/invoices` returns it.
 *
 * The PDF is fetched per row from `/api/invoices/[id]` only when it is ready,
 * so the list stays cheap and a pending invoice reads as pending rather than
 * as a broken download.
 */
export interface InvoiceListRow {
  id: string;
  number: string;
  /** Activation event this document was issued for, when one exists. */
  activationEventId: string | null;
  issuedAt: string;
  /** TND millimes — format with `formatMillimes`, never as USD. */
  totalMillimes: number;
  status: string;
  hasPdf: boolean;
}

/** The response envelope of `GET /api/invoices`. */
export interface InvoiceListResponse {
  object: 'list';
  data: InvoiceListRow[];
}

export type { KeyView, UsageRowView };

/** The plan catalog row as `/api/plans` returns it. */
export type PlanListResponse = { plans: PublicPlan[] };