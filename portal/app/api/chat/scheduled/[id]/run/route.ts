/**
 * POST /api/chat/scheduled/[id]/run — run one schedule now.
 *
 * The cron path (`runDueSchedules`) waits for `next_run_at`. This is the
 * "try it without waiting an hour" door, and it is metered exactly like the
 * cron run: `runScheduleNow` delegates to the same `runOne`, so a manual run
 * spends the plan's tokens and lands in the ledger the same way.
 *
 * Private by default: `/api/chat/*` is not on the published list
 * (`lib/security/route-policy.ts`), so `tests/route-auth.test.ts` files this
 * route as tenant data without a policy edit.
 */
import { requireActiveOrgOrDeviceKey } from '@/lib/device/actor';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { runScheduleNow } from '@/lib/chat/schedule-run';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const ctx = await requireActiveOrgOrDeviceKey(request);
    const { id } = await params;
    if (!UUID.test(id)) return jsonError('not_found', 'That schedule does not exist.');

    const result = await runScheduleNow({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      id,
    });
    if (!result.ok) {
      return jsonError(result.code ?? 'upstream', result.error ?? 'The scheduled run failed.');
    }
    return Response.json({ ran: true });
  } catch (e) {
    return errorResponse(e);
  }
}
