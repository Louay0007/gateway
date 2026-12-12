/**
 * GET /api/v1/usage — the account's quota state, for the key that asked.
 *
 * THE SAME WALL THE GATEWAY ENFORCES. This route calls `getAllowedModels()`,
 * the single function the enforcement jobs and the dashboard also read, so a
 * client can never be told "you have prompts left" by the API and refused by
 * the gateway in the same second. It deliberately does not re-count anything.
 *
 * THE UNIT IS THE PROMPT. One prompt is one human message, counted DISTINCT
 * on `prompt_id` (0059) over API routes only (0066): tool calls, retries and
 * chat turns do not spend it. `prompts` is `{used, limit, remaining,
 * enforced}` when the plan publishes an allowance, and `enforced: false`
 * marks a pinned subscription that is shown the number without being cut by
 * it. `prompts: null` means no allowance is published at all (Enterprise).
 *
 * TOKENS ARE REPORTED AND NEVER BLOCK. Since the prompt ladder they are the
 * cost view, not a quota; `blocks_spend: false` says so in the payload so a
 * client cannot mistake `limits` for a second wall.
 */

import { authenticateApiV1, v1Json } from '@/lib/api/v1';
import { errorResponse } from '@/lib/api/errors';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateApiV1(request);
  if (!auth.ok) return auth.response;

  try {
    const wall = await getAllowedModels(auth.caller.organizationId);

    return v1Json({
      object: 'usage',
      plan: { code: wall.planCode, kind: wall.kind },
      period: wall.period
        ? { start: wall.period.start.toISOString(), end: wall.period.end.toISOString() }
        : null,
      // The meter as reported: used / limit / remaining / enforced. Present
      // even on pinned pre-0061 terms (enforced: false), because "how many
      // have I used, out of what" is a fair question on any account.
      prompts: wall.promptAllowance,
      chat: {
        // Paid chat is unlimited (0066); the trial shares its prompts and
        // the free tier is capped per Tunis day.
        unlimited: wall.kind === 'paid',
        daily: wall.dailyChat,
      },
      models: {
        entitled: wall.entitled,
        chat: wall.chatModels,
        api: wall.apiModels,
      },
      tokens: {
        used_by_model: wall.usedTokensBy,
        limits: wall.tokenLimits,
        // Explicit: these are the cost view, not a second quota.
        blocks_spend: false,
      },
      key: { expires_at: auth.caller.expiresAt },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
