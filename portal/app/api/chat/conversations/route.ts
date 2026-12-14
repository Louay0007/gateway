/**
 * GET /api/chat/conversations — the sidebar list.
 *
 * Scoped to the caller's org AND user inside lib/chat/service.ts. There is
 * no pagination parameter yet on purpose: the query is bounded by
 * `archived_at IS NULL` and a 100-row cap, and keyset pagination for a list
 * that a real account fills in months is machinery for a problem we do not
 * have. The cap is the thing that has to change first, and it is one
 * number.
 */

import { z } from 'zod';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { createConversation, listConversations } from '@/lib/chat/service';
import { requireActiveOrgOrDeviceKey } from '@/lib/device/actor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const ctx = await requireActiveOrgOrDeviceKey(request);
    const conversations = await listConversations({
      organizationId: ctx.orgId,
      userId: ctx.userId,
    });
    return Response.json({ conversations }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return errorResponse(e);
  }
}

const Create = z.object({
  alias: z.string().min(1).max(40),
  firstMessage: z.string().min(1).max(4000),
});

/**
 * POST /api/chat/conversations — create the row a device client's first
 * turn will append to, so the conversation exists (and shows in the web
 * sidebar) before its first message lands. The browser never calls this:
 * its first POST /api/chat creates implicitly. Session and device-key
 * auth both resolve through the same dual helper as the list.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const ctx = await requireActiveOrgOrDeviceKey(request);
    let body: z.infer<typeof Create>;
    try {
      body = Create.parse(await request.json());
    } catch {
      return jsonError('validation', 'Invalid conversation.');
    }
    const created = await createConversation({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      alias: body.alias,
      firstMessage: body.firstMessage,
    });
    return Response.json(created, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
