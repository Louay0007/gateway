/**
 * PATCH /api/admin/activation-codes/[id] — void or re-activate an UNUSED
 * code. STAFF ONLY, `owner`.
 *
 * THERE IS NO DELETE. A code row is the redemption record once used; an
 * unused code is voided (`active = false`) to refuse redemption and kept
 * so the audit trail keeps naming it. A redeemed code cannot be changed at
 * all (409) — use the subscription lifecycle on the account instead.
 */

import { z } from 'zod';

import { requireStaff } from '@/lib/auth/authorize';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { setActivationCodeActive } from '@/lib/activation-codes/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const Body = z.object({ active: z.boolean() });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('validation', 'Request body must be JSON.');
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return jsonError('validation', 'active must be true or false.');

  try {
    const staff = await requireStaff('owner');
    const { id } = await params;
    if (!UUID.test(id)) return jsonError('not_found', 'No such activation code.');

    const result = await setActivationCodeActive(staff.id, id, parsed.data.active);
    if (!result.ok) {
      const code =
        result.error === 'not_found'
          ? 'not_found'
          : result.error === 'conflict' || result.error === 'already_used'
            ? 'conflict'
            : 'validation';
      return jsonError(code, result.message);
    }
    return Response.json({ ok: true, active: parsed.data.active });
  } catch (e) {
    return errorResponse(e);
  }
}
