/**
 * GET /api/invoices — this account's invoices, newest first.
 *
 * Session-scoped like every dashboard route: the org comes from
 * `requireActiveOrg()`, never from the request. Each row says whether its PDF
 * is ready, so the billing page can render a list without asking per row.
 */

import { errorResponse } from '@/lib/api/errors';
import { requireActiveOrg } from '@/lib/auth/authorize';
import { listInvoices } from '@/lib/invoices/data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    const ctx = await requireActiveOrg();
    const rows = await listInvoices(ctx.orgId, 50, ctx.userId);
    return Response.json(
      { object: 'list', data: rows },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
