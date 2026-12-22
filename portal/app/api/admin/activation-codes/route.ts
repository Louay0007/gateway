/**
 * GET  /api/admin/activation-codes — every activation code (hint only, no
 *      plaintext, no hash).
 * POST /api/admin/activation-codes — create 1..20 single-use codes for a
 *      Zaino Pro or Zaino Max monthly plan. The plaintexts are returned in
 *      THIS response only.
 *
 * STAFF ONLY. Reading is `support`; creating is `owner` — a code is money
 * with no customer attached, the same tier as creating a trial code or
 * editing the plan catalog.
 */

import { z } from 'zod';

import { requireStaff } from '@/lib/auth/authorize';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { createActivationCodes, listActivationCodes } from '@/lib/activation-codes/service';
import { MAX_BATCH } from '@/lib/activation-codes/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CreateBody = z.object({
  planCode: z.string().trim().min(1).max(40),
  count: z.number().int().min(1).max(MAX_BATCH).optional(),
  assignOrganizationId: z.string().regex(UUID, 'That account is not valid.').nullable().optional(),
});

export async function GET(): Promise<Response> {
  try {
    await requireStaff('support');
    return Response.json({ rows: await listActivationCodes() });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('validation', 'Request body must be JSON.');
  }

  const parsed = CreateBody.safeParse(body);
  if (!parsed.success) {
    return jsonError('validation', parsed.error.issues[0]?.message ?? 'Invalid activation code request.');
  }

  try {
    const staff = await requireStaff('owner');
    const result = await createActivationCodes(staff.id, parsed.data);
    if (!result.ok) {
      const code =
        result.error === 'validation' || result.error === 'plan_not_allowed' ? 'validation' : 'conflict';
      return jsonError(code, result.message ?? 'That code could not be created.');
    }
    return Response.json({
      ok: true,
      codes: result.codes,
      planCode: result.planCode,
      planName: result.planName,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
