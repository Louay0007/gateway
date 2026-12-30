/**
 * POST /api/admin/topups — grant a pay-as-you-go pack to an account.
 *
 * STAFF ONLY (`owner`). The customer buys over WhatsApp first; this confirms
 * the payment and adds the pack's prompts to the plan allowance until the
 * period ends. The pack must be one of `PAYG_PACKS` (lib/payg/policy.ts).
 */

import { z } from 'zod';

import { requireStaff } from '@/lib/auth/authorize';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { grantTopup } from '@/lib/payg/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GrantBody = z.object({
  organizationId: z.string().regex(UUID, 'That account is not valid.'),
  packId: z.string().trim().min(1).max(40),
});

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('validation', 'Request body must be JSON.');
  }

  const parsed = GrantBody.safeParse(body);
  if (!parsed.success) {
    return jsonError('validation', parsed.error.issues[0]?.message ?? 'Invalid top-up request.');
  }

  try {
    const staff = await requireStaff('owner');
    const result = await grantTopup(parsed.data.organizationId, parsed.data.packId, staff.id);
    if (!result.ok) {
      const code = result.error === 'invalid_pack' ? 'validation' : 'conflict';
      return jsonError(code, result.message ?? 'The top-up could not be granted.');
    }
    return Response.json({ ok: true, topup: result.topup });
  } catch (e) {
    return errorResponse(e);
  }
}
