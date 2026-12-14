/**
 * POST /api/chat/conversations/:id/messages — append finished turns.
 *
 * For device clients (mobile) that stream inference themselves over
 * /v1/chat/completions: after the local turn completes, the client
 * mirrors the user+assistant pair here so the SAME conversation renders
 * in the web sidebar. This is a write of completed rows only — it never
 * runs inference, never touches the quota wall (the /v1 turn already
 * metered through the gateway), and ownership is the same org+user
 * scope as every other conversation route (404, never 403).
 */

import { z } from 'zod';

import { errorResponse, jsonError } from '@/lib/api/errors';
import { appendMessage, getConversation } from '@/lib/chat/service';
import { requireActiveOrgOrDeviceKey } from '@/lib/device/actor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Append = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(512_000),
        reasoning: z.string().nullable().optional(),
        model: z.string().max(120).nullable().optional(),
        status: z.enum(['complete', 'error', 'aborted']).optional(),
      }),
    )
    .min(1)
    .max(10),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return jsonError('not_found', 'Conversation not found.');
    }

    const ctx = await requireActiveOrgOrDeviceKey(request);
    const conversation = await getConversation({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      conversationId: id,
    });
    if (!conversation) return jsonError('not_found', 'Conversation not found.');

    let body: z.infer<typeof Append>;
    try {
      body = Append.parse(await request.json());
    } catch {
      return jsonError('validation', 'Invalid messages.');
    }

    const ids: string[] = [];
    for (const message of body.messages) {
      ids.push(
        await appendMessage({
          conversationId: id,
          role: message.role,
          content: message.content,
          reasoning: message.reasoning ?? null,
          model: message.model ?? null,
          status: message.status ?? 'complete',
        }),
      );
    }
    return Response.json({ ids }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
