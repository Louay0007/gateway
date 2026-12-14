/**
 * /api/chat/messages/[id]/feedback — thumbs up/down on one answer (0064).
 *
 * PUT stores, switches, or clears this user's rating for the message.
 *
 * A NULL RATING IS A CLEAR, not a third state. Pressing the thumb you
 * already have removes the rating; pressing the other switches it. The
 * frontend resolves that with `nextRating()` (lib/chat/feedback.ts), so the
 * body this route receives is already the final value.
 *
 * THERE IS NO GET. A reopened transcript is seeded with the caller's
 * ratings by the page (one query for the whole conversation), and a live
 * turn starts unrrated — so a per-message read would exist only to refetch
 * what the render already holds.
 *
 * OWNERSHIP IS NOT TAKEN FROM THE BODY. `setMessageFeedback` proves the
 * message belongs to a conversation owned by this user in this org; a
 * missing, malformed or foreign id is the same 404, so the endpoint is not
 * an oracle for which message ids exist.
 */
import { z } from 'zod';

import { errorResponse, jsonError } from '@/lib/api/errors';
import { requireActiveOrgOrDeviceKey } from '@/lib/device/actor';
import { normalizeComment } from '@/lib/chat/feedback';
import { setMessageFeedback } from '@/lib/chat/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();

const Put = z.object({
  /** null clears. `up`/`down` store or switch. */
  rating: z.enum(['up', 'down']).nullable(),
  comment: z.string().max(2000).nullable().optional(),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await params;
    // A malformed id is a 404, not a 400 — same reason as the message routes.
    if (!uuid.safeParse(id).success) return jsonError('not_found', 'Message not found.');

    const ctx = await requireActiveOrgOrDeviceKey(request);

    let body: z.infer<typeof Put>;
    try {
      body = Put.parse(await request.json());
    } catch {
      return jsonError('validation', 'A rating must be up, down, or removed.');
    }

    const ok = await setMessageFeedback({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      messageId: id,
      rating: body.rating,
      // Trim to a one-line reason or store nothing; never a whitespace row.
      comment: normalizeComment(body.comment ?? null),
    });
    if (!ok) return jsonError('not_found', 'Message not found.');

    return Response.json({ messageId: id, rating: body.rating });
  } catch (e) {
    return errorResponse(e);
  }
}
