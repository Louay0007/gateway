/**
 * Billing state vocabulary — pure, zero infrastructure.
 *
 * Split out of service.ts on purpose, for the same reason
 * lib/entitlements/policy.ts is separate from sync.ts: the rules that
 * decide what a payment means must be testable without Postgres.
 * Importing service.ts pulls in `db`, which throws outside a configured
 * environment; this file imports nothing but a type.
 */

import type { PromoView } from './promo';
import { promoView } from './promo';

/** What the dashboard shows, in customer language. */
export type PlanState =
  | 'no_subscription'
  | 'pending'
  | 'active'
  | 'past_due'
  | 'unpaid'
  | 'canceled'
  | 'paused';

/**
 * Internal row states → customer-facing states.
 *
 * `incomplete` maps to `pending` here, but `planStateFor` narrows it down:
 * an incomplete row WITHOUT payment evidence (no D17 proof submitted)
 * stays `no_subscription` — an abandoned checkout must not read as a
 * pending payment. See service.ts.
 *
 * `trialing` is a LIVE status again (free trial codes, migration 0017:
 * redeem → `subscriptions.status = 'trialing'` → full access for the
 * window). The client vocabulary has no `trialing` branch and the intended
 * reading of a trial is full access, so it maps to
 * `active`; casting it straight through would hand the dashboard a state
 * it cannot render.
 */
export function planStateFromStatus(status: string): PlanState {
  if (status === 'incomplete') return 'pending';
  if (status === 'trialing') return 'active';
  return status as PlanState;
}

/** The subset of a plan row that is safe to show a customer. */
export interface PlanSummary {
  code: string;
  name: string;
  description: string | null;
  /** USD list price. */
  priceCents: number;
  /**
   * Exact dinar ask, or null when the plan has none and the price is
   * USD-only. Two independent prices since 0037: the D17 rail charges
   * `priceTndMillimes`, Dodo charges `priceCents`. Nothing converts
   * between them at checkout, so display code must NOT derive one from
   * the other either.
   */
  priceTndMillimes: number | null;
  /**
   * Live seasonal discount, or null when no promotion is running. The
   * catalog `priceCents` above stays the list price; `promo.priceCents` is
   * what the customer actually pays. Display code must read
   * `promo?.priceCents ?? priceCents`.
   */
  promo: PromoView | null;
  interval: string;
  includedSpendCents: number;
  hardCapCents: number | null;
  rpmLimit: number | null;
  tpmLimit: number | null;
  maxConcurrentRequests: number | null;
  maxKeys: number;
  rateMultiplierBps: number;
  models: string[];
  /** Raw blended tokens; the values SUM to the plan's shared pool (0039). */
  tokenLimits: Record<string, number>;
  /** Blended tokens per Tunis day (0043). Null = no daily limit. */
  dailyTokenCap: number | null;
  /**
   * The plan's monthly prompt allowance (0061), or null when it states none.
   *
   * THIS IS THE QUOTA. It is the number the plan is sold by and the only one
   * that withdraws access (`allowed-models.ts`). Token figures above are
   * reported, not enforced, so any screen that presents a limit to the
   * customer should use this one.
   */
  promptLimit: number | null;
}

/** Project a plan row onto the customer-safe shape. */
export function summarizePlan(row: {
  code: string;
  name: string;
  description: string | null;
  priceCents: number;
  priceTndMillimes?: number | null;
  interval: string;
  includedSpendCents: number;
  hardCapCents: number | null;
  rpmLimit: number | null;
  tpmLimit: number | null;
  maxConcurrentRequests: number | null;
  maxKeys: number;
  rateMultiplierBps: number;
  models: string[];
  tokenLimits?: Record<string, number> | unknown;
  dailyTokenCap?: number | null;
  promptLimits?: Record<string, number> | unknown;
}, now: Date = new Date()): PlanSummary {
  // JSONB columns arrive as `unknown` from Drizzle. Cast safely — a
  // malformed token value defaults to empty = UNLIMITED for that alias
  // (see quota.ts TOKEN WALL note), never Infinity from a bad number.
  const rawTok = row.tokenLimits;
  const tokenLimits: Record<string, number> = {};
  if (rawTok && typeof rawTok === 'object' && !Array.isArray(rawTok)) {
    for (const [k, v] of Object.entries(rawTok as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        tokenLimits[k] = v;
      }
    }
  }

  // Same defensive cast as `tokenLimits`: a malformed value must read as
  // "no allowance stated" (unlimited), never as a zero that walls the
  // customer the moment they send a message.
  const rawPrompt = row.promptLimits;
  const promptAll =
    rawPrompt && typeof rawPrompt === 'object' && !Array.isArray(rawPrompt)
      ? Number((rawPrompt as Record<string, unknown>).all ?? 0)
      : 0;

  return {
    code: row.code,
    name: row.name,
    description: row.description,
    priceCents: row.priceCents,
    priceTndMillimes: row.priceTndMillimes ?? null,
    // The dinar ask is what a Tunisian customer reads, so the sale is
    // projected onto it as well as the card price.
    promo: promoView(row.priceCents, now, undefined, row.priceTndMillimes ?? null),
    interval: row.interval,
    includedSpendCents: row.includedSpendCents,
    hardCapCents: row.hardCapCents,
    rpmLimit: row.rpmLimit,
    tpmLimit: row.tpmLimit,
    maxConcurrentRequests: row.maxConcurrentRequests,
    maxKeys: row.maxKeys,
    rateMultiplierBps: row.rateMultiplierBps,
    models: row.models,
    tokenLimits,
    dailyTokenCap: row.dailyTokenCap ?? null,
    promptLimit:
      Number.isFinite(promptAll) && promptAll > 0 ? promptAll : null,
  };
}

// ───────────────────────────────────────────────────────────────────────
//  Errors — the same vocabulary the API envelope speaks
// ───────────────────────────────────────────────────────────────────────

export type BillingErrorCode =
  | 'validation'
  | 'not_found'
  | 'conflict'
  | 'forbidden'
  | 'upstream'
  | 'internal'
  | 'payment_required';

const ERROR_STATUS: Record<BillingErrorCode, number> = {
  validation: 400,
  not_found: 404,
  conflict: 409,
  forbidden: 403,
  upstream: 502,
  internal: 500,
  payment_required: 402,
};

export class BillingError extends Error {
  constructor(readonly code: BillingErrorCode, message: string) {
    super(message);
    this.name = 'BillingError';
  }
  get status(): number {
    return ERROR_STATUS[this.code];
  }
}

// ───────────────────────────────────────────────────────────────────────
//  The post-payment destination
// ───────────────────────────────────────────────────────────────────────

/**
 * Where a customer lands after paying. Default when nothing better is known.
 *
 * There are two billing screens (`/settings?tab=plan` in the chat shell and
 * `/dashboard/billing` in the console) and a customer may pay from either,
 * so the destination has to travel with the checkout rather than be
 * assumed.
 */
export const DEFAULT_RETURN_PATH = '/settings?tab=plan';

/**
 * Only same-site relative paths are accepted.
 *
 * This value arrives from the URL and becomes the page a customer lands on
 * straight after paying. An open redirect there is a phishing primitive:
 * the attacker picks the destination, and the victim arrives at it from a
 * genuine payment. `//evil.com` is the case a bare `startsWith('/')` check
 * misses, and `/\evil.com` is the case a browser-trimming one misses.
 *
 * Defined here, once: it had been copy-pasted into the checkout page and
 * the dev-pay action, and a rule about open redirects that exists in two
 * places is a rule that will be fixed in one of them.
 */
export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_RETURN_PATH;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return DEFAULT_RETURN_PATH;
  }
  return raw;
}
