/**
 * GET /api/invoices/[id] — the stored PDF.
 *
 * TWO SCOPES, BOTH REQUIRED: the session's active org AND the invoice id. The
 * query filters on `organization_id = ctx.orgId`, so a guessed uuid from
 * another tenant is a 404, not a file.
 *
 * NOT READY IS 409, NOT 404. The invoice exists (the customer just paid) and
 * the PDF has not been compiled yet; answering "not found" would read as
 * "your invoice does not exist" and invite a support mail. 409 says the
 * resource is real and not ready.
 */

import { errorResponse, jsonError } from '@/lib/api/errors';
import { requireActiveOrg } from '@/lib/auth/authorize';
import { invoicePdf } from '@/lib/invoices/data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return jsonError('validation', 'Invalid invoice id.');
  }

  try {
    const ctx = await requireActiveOrg();
    const row = await invoicePdf(ctx.orgId, id, ctx.userId);
    if (!row) return jsonError('not_found', 'Invoice not found.');
    if (!row.pdf) {
      return jsonError('conflict', 'The invoice exists but its PDF is still being generated.');
    }

    return new Response(new Uint8Array(row.pdf), {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `inline; filename="${row.number}.pdf"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
