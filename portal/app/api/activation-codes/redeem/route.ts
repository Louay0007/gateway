/**
 * POST /api/activation-codes/redeem — apply a single-use activation code.
 *
 * Requires a signed-in user with an active organization, a verified email,
 * and the `owner` role (a code is a purchased month; the same rule as
 * `POST /api/subscription/change-plan`). Body: { code: string }.
 *
 * A per-user throttle (10 attempts / 15 min) makes guessing a code
 * infeasible and is cleared on success — the same pattern as the chat
 * throttle. Every refusal goes through the shared envelope
 * (`{ error: { code, message } }`, lib/api/errors.ts).
 */
import { z } from 'zod';

import { currentUser, requireActiveOrg, roleAtLeast } from '@/lib/auth/authorize';
import { requireVerifiedEmail } from '@/lib/auth/verify-email';
import { clearLimit, MINUTE, rateLimit } from '@/lib/api/ratelimit';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { redeemActivationCode, type ActivationError } from '@/lib/activation-codes/service';
import { looksLikeCode } from '@/lib/activation-codes/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Body = z.object({ code: z.string().trim().min(1).max(64) });

const ERROR_MAP: Record<
  ActivationError,
  'not_found' | 'gone' | 'validation' | 'conflict' | 'forbidden' | 'internal'
> = {
  invalid_code: 'not_found',
  code_void: 'gone',
  code_used: 'conflict',
  assigned_other: 'conflict',
  active_plan: 'conflict',
  plan_not_eligible: 'conflict',
  org_not_found: 'forbidden',
  no_such_plan: 'not_found',
  plan_not_allowed: 'validation',
  assigned_org_not_found: 'not_found',
  validation: 'validation',
  conflict: 'conflict',
  not_found: 'not_found',
  already_used: 'conflict',
};

export async function POST(request: Request): Promise<Response> {
  const user = await currentUser();
  if (!user) return jsonError('unauthorized', 'Sign in to activate a code.');

  let ctx: { orgId: string; userId: string; role: Parameters<typeof roleAtLeast>[0] };
  try {
    ctx = await requireActiveOrg();
  } catch {
    return jsonError('forbidden', 'You must have an organization to activate a code.');
  }

  // Only the account owner can commit a purchased month (same rule as
  // plan changes). A developer or viewer must ask the owner.
  if (!roleAtLeast(ctx.role, 'owner')) {
    return jsonError('forbidden', 'Only the account owner can activate a code.');
  }

  // An unverified address must not spend money or apply a purchased month.
  try {
    await requireVerifiedEmail(ctx.userId);
  } catch {
    return jsonError(
      'forbidden',
      'Confirm your email address first — check your inbox for the link, or resend it from your dashboard.',
    );
  }

  const throttle = await rateLimit(`activation-code:user:${ctx.userId}`, {
    max: 10,
    windowMs: 15 * MINUTE,
  });
  if (!throttle.allowed) {
    return jsonError(
      'rate_limited',
      'Too many attempts. Wait a few minutes and try again.',
      { 'Retry-After': String(throttle.retryAfterSeconds) },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('validation', 'Request body must be JSON.');
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return jsonError('validation', 'A code is required.');
  }
  if (!looksLikeCode(parsed.data.code)) {
    // Shape is checked before the database so an obvious typo is answered
    // as a validation error without burning a lookup — and the message does
    // not distinguish it from an unknown code of the right shape.
    return jsonError('not_found', 'That code is not valid. Check for typos and try again.');
  }

  const result = await redeemActivationCode(ctx.userId, ctx.orgId, parsed.data.code);

  if (!result.ok) {
    return jsonError(
      ERROR_MAP[result.error ?? 'invalid_code'],
      result.message ?? 'That code could not be activated.',
    );
  }

  // Success clears the throttle so an honest user never accrues attempts.
  await clearLimit(`activation-code:user:${ctx.userId}`);

  return Response.json({
    ok: true,
    planCode: result.planCode,
    planName: result.planName,
    periodStart: result.periodStart,
    periodEnd: result.periodEnd,
    syncOk: result.syncOk ?? true,
    message: result.message,
  });
}
