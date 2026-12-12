/**
 * GET /api/v1/models — the model aliases available to this key.
 *
 * ALIAS-ONLY, ALWAYS. `id` is a tier (`fast`, `smart`, `frontier`, `fable`)
 * or a retrieval alias (`embed`, `embed-query`, `rerank`); no upstream model
 * name ever appears. That is what makes an engine swap a config change
 * rather than a customer migration.
 *
 * `chat` and `api` are the two live permissions and they can differ:
 * a paid account that has spent its API prompts still chats (0066), so
 * `chat: true, api: false` is a normal state, not an error. A client that
 * only needs chat should filter on `chat`.
 */

import { authenticateApiV1, v1Json } from '@/lib/api/v1';
import { errorResponse } from '@/lib/api/errors';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import { isInferenceAlias } from '@/lib/pricing/alias';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateApiV1(request);
  if (!auth.ok) return auth.response;

  try {
    const wall = await getAllowedModels(auth.caller.organizationId);
    return v1Json({
      object: 'list',
      plan_code: wall.planCode,
      plan_kind: wall.kind,
      data: wall.entitled.map((alias) => ({
        id: alias,
        object: 'model',
        owned_by: 'zaino',
        kind: isInferenceAlias(alias) ? (alias === 'rerank' ? 'rerank' : 'embedding') : 'chat',
        chat: wall.chatModels.includes(alias),
        api: wall.apiModels.includes(alias),
      })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
