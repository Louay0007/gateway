/**
 * POST /api/checkout — start a subscription.
 *
 * Body: { planCode, method?, returnPath? }.
 *
 * `method` is the customer's payment choice, and there is exactly one left
 * on the self-serve surface: 'dodo', the international card checkout in USD.
 * The manual rail was retired to staff action — a transfer is agreed in a
 * conversation and granted with /api/admin/orgs/[id]/grant-plan, so there is
 * no customer-startable path that creates a payment claim we have to chase.
 *
 * The field stays optional and still validates a closed set: an older client
 * that sends a retired rail name gets a 400 rather than silently paying by card, which
 * would be the worst possible answer to "I chose a transfer".
 *
 * The org comes from the session, never the body — a checkout that trusted
 * the body's org id is a free upgrade for anyone who can count.
 */

import { z } from 'zod';
import { requireActiveOrg, roleAtLeast } from '@/lib/auth/authorize';
import { requireVerifiedEmail } from '@/lib/auth/verify-email';
import { beginCheckout } from '@/lib/billing';
import { errorResponse, jsonError } from '@/lib/api/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  planCode: z.string().trim().min(1).max(40),
  // Only the card rail is customer-startable. No other rail name is in
  // this list: a client still offering it should fail loudly here rather
  // than have the transfer silently become a card charge.
  method: z.enum(['dodo']).optional(),
  // Where to land after paying. Optional, and VALIDATED IN THE SERVICE
  // (lib/billing/state.ts safeReturnPath) rather than here, so the open
  // redirect rule has exactly one definition and the dev-pay action
  // cannot enforce a different one. A bad value is not a 400: it falls
  // back to the default, because a customer one step from paying should
  // not be stopped by a malformed destination.
  returnPath: z.string().max(512).optional(),
});

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('validation', 'Request body must be JSON.');
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError('validation', parsed.error.issues[0]?.message ?? 'Invalid request.');
  }

  try {
    const ctx = await requireActiveOrg();
    // Unverified address: the receipt, the renewal warning and the
    // card-charge confirmation all go here, so an address that cannot
    // receive mail cannot hold a paid subscription safely.
    await requireVerifiedEmail(ctx.userId);
    // Owner only: this is a billing commitment.
    if (!roleAtLeast(ctx.role, 'owner')) {
      return jsonError('forbidden', 'Only the account owner can subscribe.');
    }

    const { intent } = await beginCheckout(
      ctx.orgId,
      parsed.data.planCode,
      ctx.userId,
      parsed.data.method ?? null,
      parsed.data.returnPath ?? null,
    );
    return Response.json({
      checkoutUrl: intent.checkoutUrl,
      subscriptionId: intent.subscriptionId,
      provider: intent.providerReference,
      method: parsed.data.method ?? null,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
