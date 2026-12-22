/**
 * GET /api/admin/activation-codes/[id]/redemptions — who redeemed one code.
 *
 * STAFF ONLY, `support`. A code is single-use, so the answer is 0 or 1 row;
 * the shape is a list to match `/api/admin/trials/[id]/redemptions`.
 */

import { requireStaff } from '@/lib/auth/authorize';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { activationCodeRedemptions } from '@/lib/activation-codes/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    await requireStaff('support');
    const { id } = await params;
    if (!UUID.test(id)) return jsonError('not_found', 'No such activation code.');
    return Response.json({ rows: await activationCodeRedemptions(id) });
  } catch (e) {
    return errorResponse(e);
  }
}
