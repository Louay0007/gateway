/**
 * GET /api/admin/invoices/[id] — the stored PDF, for the staff console.
 *
 * STAFF ONLY, `read_only`. The customer route is session-org scoped and a
 * staff member has no active customer org, so the console cannot reuse it.
 * Same contract as the customer route: 404 for an unknown id, 409 when the
 * invoice exists but its PDF is still compiling.
 */

import { errorResponse, jsonError } from '@/lib/api/errors';
import { requireStaff } from '@/lib/auth/authorize';
import { adminInvoicePdf } from '@/lib/invoices/data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    await requireStaff('read_only');
  } catch (e) {
    return errorResponse(e);
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return jsonError('validation', 'Invalid invoice id.');
  }

  try {
    const row = await adminInvoicePdf(id);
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
