/**
 * Activation codes — the PURE rules (no db, no env, no clock captured).
 *
 * Split out of `service.ts` for the same reason `lib/admin/grant-schema.ts`
 * is split out of `lib/admin/subscriptions.ts`: the code format, the
 * hashing rule and the redemption state machine are the parts whose wrong
 * answers are SILENT (a code that is guessable, a code accepted twice, a
 * month that starts at the wrong instant). They must be testable without
 * Postgres.
 *
 * THE CODE A CUSTOMER TYPES. `ZN-PRO-7K2M-9QXD` — a plan prefix and eight
 * characters from an alphabet with no look-alikes (no O/0, I/1/L): the code
 * is read off a WhatsApp message and typed by hand. 32^8 ≈ 1.1 × 10^12, and
 * a code is single-use with a per-user throttle at redemption — guessing is
 * not a path.
 */

import { createHash, randomBytes } from 'node:crypto';
import { addMonthsClamped, periodFor, type PlanInterval, type Period } from '@/lib/admin/grant-schema';

/** Plan prefixes that may carry an activation code (cosmetic; `plan_id` is the authority). */
export const CHOOSABLE_PLAN_CODES = ['pro', 'max', 'unlimited'] as const;
export type ChoosablePlanCode = (typeof CHOOSABLE_PLAN_CODES)[number];

/** 32 unambiguous characters — no O/0, I/1 (L reads clearly next to 4 in the code's own font). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_BODY_CHARS = 8;
/** Total length of the normalised code: `ZN-` + plan (3) + `-` + 4 + `-` + 4. */
export const CODE_LENGTH = 3 + 3 + 1 + 4 + 1 + 4;

/** Staff may mint at most this many codes in one request. */
export const MAX_BATCH = 20;

/**
 * The prefix a plan's codes carry. Derived from the plan CODE, not the
 * display name: `pro` → `ZN-PRO-`, `max` → `ZN-MAX-`.
 */
export function codePrefixFor(planCode: ChoosablePlanCode | string): string {
  return `ZN-${String(planCode).toUpperCase().slice(0, 3)}-`;
}

/**
 * One random, normalised code for a plan.
 *
 * `randomBytes` with rejection sampling is unnecessary: our alphabet is 32
 * characters and a byte modulo 32 is exactly 5 bits, so `b & 31` is uniform.
 */
export function generateCode(planCode: ChoosablePlanCode | string): string {
  const prefix = codePrefixFor(planCode);
  const bytes = randomBytes(CODE_BODY_CHARS);
  let body = '';
  for (let i = 0; i < CODE_BODY_CHARS; i++) {
    if (i === 4) body += '-';
    body += CODE_ALPHABET[bytes[i]! & 31];
  }
  // If a random character lands on a dash position's neighbour it is still
  // from the alphabet (no dash in it), so the shape is fixed.
  return `${prefix}${body}`;
}

/**
 * The one form a code is compared and stored in: trimmed, upper-cased,
 * dashes kept. `zn-pro-7k2m-9qxd` and ` ZN-PRO-7K2M-9QXD ` are the same
 * code — a customer typing it from a chat must not be rejected for case.
 */
export function normalizeCode(raw: string): string {
  return String(raw ?? '').trim().toUpperCase();
}

/**
 * Storage hash. SHA-256 hex — the same reasoning as `keyHashFor` in
 * `lib/keys/policy.ts`: we only ever need to answer "is this the code we
 * issued?", never "what was the code", so a fast unsalted hash is right.
 * There is no plaintext column, so a database dump cannot leak a usable code.
 */
export function hashCode(normalised: string): string {
  return createHash('sha256').update(normalised, 'utf8').digest('hex');
}

/** Last four characters, shown to staff. Never enough to guess the code. */
export function hintFor(normalised: string): string {
  return normalised.slice(-4);
}

/** Whether a raw string has the shape of a code at all (before any lookup). */
export function looksLikeCode(raw: string): boolean {
  const c = normalizeCode(raw);
  return /^ZN-[A-Z0-9]{3}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c) && c.length === CODE_LENGTH;
}

// ───────────────────────────────────────────────────────────────────────
//  Plan eligibility
// ───────────────────────────────────────────────────────────────────────

export interface PlanLike {
  code: string;
  interval: string;
}

/**
 * Only Zaino Pro, Zaino Max and Zaino Unlimited, and only their MONTHLY
 * plans, may be sold by activation code. Checked at CREATION (a code is
 * bound to a plan id) and again at REDEMPTION (a plan row could be edited
 * in between — the console allows editing a plan's interval).
 */
export function isRedeemablePlan(plan: PlanLike | null | undefined): boolean {
  if (!plan) return false;
  return (
    (CHOOSABLE_PLAN_CODES as readonly string[]).includes(plan.code) &&
    plan.interval === 'month'
  );
}

export function isChoosablePlanCode(code: string): code is ChoosablePlanCode {
  return (CHOOSABLE_PLAN_CODES as readonly string[]).includes(code);
}

// ───────────────────────────────────────────────────────────────────────
//  The redemption state machine
// ───────────────────────────────────────────────────────────────────────

export type RedemptionVerdict =
  | 'ok'
  | 'invalid_code'
  | 'code_void'
  | 'code_used'
  | 'assigned_other'
  | 'active_plan'
  | 'plan_not_eligible';

export interface CodeState {
  active: boolean;
  usedAt: Date | string | null;
  assignedOrganizationId: string | null;
}

export interface SubscriptionState {
  status: string;
  currentPeriodEnd: Date | string | null;
}

/**
 * Decide whether this org may redeem this code right now.
 *
 * PURE on purpose: every branch is a row in `tests/activation-codes.test.ts`.
 * The SQL path re-checks the same rules (`used_at IS NULL` in the UPDATE,
 * `status = 'active' AND current_period_end > now()` in the row lock) — this
 * function is what produces the honest message for the refusal, and the
 * service uses it for the pre-check message only after the row lock is held.
 *
 * THE RULE. A code opens ONE MONTH that starts when it is applied. So it is
 * refused when a paid month is STILL RUNNING (`active` with an end in the
 * future) — the purchased month would be swallowed by the running one. A
 * lapsed month (`past_due`, `canceled`, `unpaid`, `paused`, `trialing`, or
 * an `active` row whose end has passed between two job ticks) is over: the
 * code opens a fresh month on the same row.
 */
export function decideRedemption(input: {
  code: CodeState;
  orgId: string;
  plan: PlanLike | null | undefined;
  subscription: SubscriptionState | null;
  now: Date;
}): RedemptionVerdict {
  const { code, orgId, plan, subscription, now } = input;

  if (code.usedAt !== null && code.usedAt !== undefined) return 'code_used';
  if (!code.active) return 'code_void';
  if (code.assignedOrganizationId && code.assignedOrganizationId !== orgId) return 'assigned_other';
  if (!isRedeemablePlan(plan)) return 'plan_not_eligible';

  if (subscription && subscription.status === 'active' && subscription.currentPeriodEnd) {
    const end = new Date(subscription.currentPeriodEnd).getTime();
    if (!Number.isNaN(end) && end > now.getTime()) return 'active_plan';
  }
  return 'ok';
}

/**
 * The window a redeemed code opens: starts NOW, one month later clamped to
 * the target month's last day (the same `addMonthsClamped` every other
 * billing path uses — 31 Jan → 28/29 Feb).
 */
export function periodFromRedemption(now: Date): Period {
  return periodFor('month' as PlanInterval, now);
}

/** Re-exported so callers import the arithmetic from one module. */
export { addMonthsClamped };
