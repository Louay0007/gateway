/**
 * GET /api/models — the aliases this account may use right now.
 *
 * The chat pages read `getAllowedModels` server-side and pass the result
 * down, so this route is not how the chat UI gets its list. It exists for
 * client-side consumers that cannot render a server component, and for
 * verifying from a terminal that the wall and the picker agree.
 *
 * Same source as the wall — never a second computation.
 */
import { errorResponse } from '@/lib/api/errors';
import { requireActiveOrg } from '@/lib/auth/authorize';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import { isInferenceAlias } from '@/lib/pricing/alias';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    const ctx = await requireActiveOrg();
    const wall = await getAllowedModels(ctx.orgId, ctx.userId);
    return Response.json(
      {
        /**
         * Every alias the plan entitles, spent ones included.
         *
         * `kind` is what a consumer branches on: a chat model picker filters
         * to `chat`, a retrieval integration filters to `embedding`/`rerank`.
         * Without it a UI either offers `embed` in a chat selector or hides
         * an alias the customer is paying for.
         *
         * `allowed` here is what CHAT may use (0066) — an exhausted prompt
         * budget no longer blanks it, because paid chat is unlimited.
         */
        models: wall.entitled.map((alias) => ({
          alias,
          kind: isInferenceAlias(alias) ? (alias === 'rerank' ? 'rerank' : 'embedding') : 'chat',
          allowed: wall.chatModels.includes(alias),
          apiAllowed: wall.apiModels.includes(alias),
          tokenLimit: wall.tokenLimits[alias] ?? null,
          usedTokens: wall.usedTokensBy[alias] ?? 0,
        })),
        planKind: wall.kind,
        dailyChat: wall.dailyChat,
        promptLimit: wall.promptLimit,
        promptsUsed: wall.promptsUsed,
        planCode: wall.planCode,
        period: wall.period
          ? { start: wall.period.start.toISOString(), end: wall.period.end.toISOString() }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
