/**
 * /api/v1/webhooks — configure where this account's events are sent.
 *
 *   GET    read the configuration (never the secret)
 *   PUT    create or update it; returns the secret ONLY when it changes
 *   DELETE stop deliveries (the endpoint row and its history are kept)
 *
 * THE SECRET IS SHOWN ONCE. It is generated server-side, returned in the PUT
 * response when created or rotated, and never readable again. A customer who
 * loses it rotates it with `rotate_secret: true`; there is no "show me".
 *
 * HTTPS AND A PUBLIC HOST are enforced here and by the table's CHECK. The
 * hostname check is literal (localhost, private ranges, .local): it cannot
 * see DNS rebinding, which is an egress-policy problem, and docs/api-v1.md
 * says exactly that rather than implying more.
 */

import { z } from 'zod';
import { authenticateApiV1, v1Json } from '@/lib/api/v1';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { isSafeWebhookUrl, WEBHOOK_EVENTS, type WebhookEvent } from '@/lib/webhooks/events';
import { deactivateOrgWebhook, getOrgWebhook, upsertOrgWebhook } from '@/lib/webhooks/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const eventSchema = z.enum(WEBHOOK_EVENTS as unknown as [WebhookEvent, ...WebhookEvent[]]);

const putSchema = z
  .object({
    url: z.string().trim().min(1).max(2048),
    events: z.array(eventSchema).min(1).max(WEBHOOK_EVENTS.length).optional(),
    active: z.boolean().optional(),
    rotate_secret: z.boolean().optional(),
  })
  .strict();

export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateApiV1(request);
  if (!auth.ok) return auth.response;

  try {
    const webhook = await getOrgWebhook(auth.caller.organizationId);
    return v1Json({
      object: 'webhook',
      configured: webhook !== null,
      // The secret is never in a read, even to the org that owns it.
      ...(webhook ?? {}),
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(request: Request): Promise<Response> {
  const auth = await authenticateApiV1(request);
  if (!auth.ok) return auth.response;

  const raw = await request.json().catch(() => null);
  const parsed = putSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('validation', parsed.error.issues[0]?.message ?? 'Invalid body.');
  }
  if (!isSafeWebhookUrl(parsed.data.url)) {
    return jsonError(
      'validation',
      'url must be a public https:// URL (no localhost, private IP, .local host or embedded credentials).',
    );
  }

  try {
    const { webhook, secret } = await upsertOrgWebhook(auth.caller.organizationId, {
      url: parsed.data.url,
      events: parsed.data.events,
      active: parsed.data.active,
      rotateSecret: parsed.data.rotate_secret,
    });
    return v1Json({
      object: 'webhook',
      configured: true,
      ...webhook,
      // Present ONLY on creation or rotation. Store it now; it is not
      // retrievable later.
      secret,
      secret_shown_once: secret !== null,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const auth = await authenticateApiV1(request);
  if (!auth.ok) return auth.response;

  try {
    const removed = await deactivateOrgWebhook(auth.caller.organizationId);
    if (!removed) return jsonError('not_found', 'No active webhook is configured for this account.');
    return v1Json({ object: 'webhook', configured: true, active: false });
  } catch (e) {
    return errorResponse(e);
  }
}
