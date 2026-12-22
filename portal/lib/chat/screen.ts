/**
 * The server-side half of the chat screen, shared by `/chat` and
 * `/chat/[id]`.
 *
 * Both pages need exactly the same three things before they can render a
 * composer: who is signed in, which org, and what the quota wall permits.
 * Written twice they would drift, and the drift would be invisible —
 * `/chat/[id]` would offer an alias the wall had already closed, and the
 * only symptom would be a 403 after the user typed a paragraph.
 */

import { redirect } from 'next/navigation';

import type { ChatMessage } from '@/components/chat/chat-view';
import type { ModelOption } from '@/components/chat/model-picker';
import { ALIAS_ORDER } from '@/components/chat/aliases';
import { currentUser, listMemberships } from '@/lib/auth/authorize';
import { ensureSessionReady } from '@/lib/auth/provision';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import { isInferenceAlias } from '@/lib/pricing/alias';
import { tokenPoolFromLimits, tokensUsedInWindow } from '@/lib/entitlements/quota';
import { webSearchConfigured } from '@/lib/chat/web-search';
import { normalizeModelOutput } from '@/lib/chat/output';

export interface ChatScreen {
  options: ModelOption[];
  allowed: string[];
  resetsAt: string | null;
  hasPlan: boolean;
  /** Which wall applies (0066): paid, trial, free, or cut (paused). */
  kind: 'paid' | 'trial' | 'free' | 'cut';
  /** Free tier only: today's used count and the cap. Null on paid/trial. */
  dailyChat: { used: number; limit: number } | null;
  /** Paid/trial: the monthly API prompt allowance and how much is spent. */
  promptLimit: number | null;
  promptsUsed: number | null;
  /** Whether the deploy has a search backend; drives the composer toggle. */
  searchAvailable: boolean;
  orgId: string;
  userId: string;
}

/**
 * Redirects rather than throwing, like the page it replaces: an anonymous
 * request has no error worth showing, it has a sign-in page.
 */
export async function loadChatScreen(): Promise<ChatScreen> {
  const user = await currentUser();
  if (!user) redirect('/sign-in');

  // The layout runs this too; `cache()` scopes it to one execution per
  // request, and the layout and page render CONCURRENTLY, so provisioning
  // in the layout alone lets this page read memberships before the
  // transaction commits (lib/auth/provision.ts states the race).
  await ensureSessionReady(user.id);

  const memberships = await listMemberships();
  const orgId = memberships[0]?.orgId;
  if (!orgId) redirect('/sign-in');

  const wall = await getAllowedModels(orgId, user.id);

  // Plan order first, then anything else the plan entitles. A plan may name
  // aliases this build has no copy for; they still render under their own
  // name (`aliasMeta`) and never under an upstream model name.
  //
  // `embed`/`rerank` are excluded: they are entitled by the same plan, but
  // they are not chat models. Offering one in the composer would send a
  // `model: "embed"` chat request, which the wall rejects with a 403 after
  // the customer has typed a paragraph.
  //
  // 0066: the picker offers what CHAT may use. For paid/trial that is
  // `entitled`; for free it is fast+smart; for a cut account the wall
  // already refuses before this page renders.
  const entitled = [...new Set(wall.chatModels)]
    .filter((alias) => !isInferenceAlias(alias))
    .sort((a, b) => rank(a) - rank(b));

  // Tokens remain for the chart and the legacy pinned rows; the visible
  // meter is now prompts (paid) or the daily count (free).
  const pool = tokenPoolFromLimits(wall.tokenLimits);
  const remaining = pool === null ? undefined : Math.max(0, pool - tokensUsedInWindow(wall.usedTokensBy));
  const options: ModelOption[] = entitled.map((alias) => ({
    alias,
    tokenLimit: pool ?? undefined,
    remainingTokens: remaining,
  }));

  return {
    options,
    allowed: wall.chatModels,
    resetsAt: formatWindowEnd(wall.period?.end ?? null),
    hasPlan: wall.kind === 'paid' || wall.kind === 'trial',
    kind: wall.kind,
    dailyChat: wall.dailyChat,
    promptLimit: wall.promptLimit,
    promptsUsed: wall.promptsUsed,
    // A deployment with no search backend hides the control entirely rather
    // than showing a button that can never succeed.
    searchAvailable: webSearchConfigured(),
    orgId,
    userId: user.id,
  };
}

/**
 * A stored transcript, as the view renders it.
 *
 * Only user and assistant turns are passed: a `system` row (there are none
 * today) would render as an assistant bubble with no attribution. A turn
 * that was cut short keeps its status so the UI can say so instead of
 * pretending the sentence ended there.
 */
export function toChatMessages(
  rows: {
    id: string;
    role: string;
    content: string;
    status: string;
    reasoning?: string | null;
    inputTokens?: number | null;
    cachedTokens?: number | null;
    outputTokens?: number | null;
    costUsd?: number | null;
    latencyMs?: number | null;
    finishReason?: string | null;
    sources?: { title: string; url: string; snippet: string }[];
    attachments?: { id: string; filename: string; kind: string; chars: number }[];
  }[],
  /** This user's ratings for the conversation, keyed by message id (0064). */
  feedback?: Map<string, { rating: 'up' | 'down'; comment: string | null }>,
): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const r of rows) {
    if (r.role !== 'user' && r.role !== 'assistant') continue;
    // `streaming`/`pending` can only be read back when the process died
    // mid-turn: no request is open by the time a page renders. Rendering
    // them as live would recreate a spinner that never stops, so the only
    // honest reading is "interrupted".
    const finish =
      r.status === 'error' ? 'error' : r.status === 'complete' ? undefined : 'aborted';
    out.push({
      id: r.id,
      role: r.role,
      // Older rows were persisted before the route learned to rewrite a
      // model-emitted `<invoke>` tool call into a fenced block. Normalise on
      // read so a reloaded conversation renders the same as a new turn and
      // the preview panel sees the HTML. Clean rows pass through untouched.
      content:
        r.role === 'assistant' && r.content.includes('<')
          ? normalizeModelOutput(r.content)
          : r.content,
      // A reopened conversation shows the same deliberation and the same
      // per-turn numbers as the live one. Reading them back is what makes
      // 0027's `reasoning` and the typed token columns worth storing.
      reasoning: r.reasoning ?? undefined,
      finish,
      // The server's own reason, so a reloaded answer cut at the token
      // ceiling still says so. Without this the transcript renders a
      // truncated reply exactly like a finished one.
      finishReason: r.finishReason ?? undefined,
      inputTokens: r.inputTokens ?? null,
      // Read back beside the fresh figure, or a reloaded turn loses the
      // cached prefix and its context reading drops by orders of magnitude.
      cachedTokens: r.cachedTokens ?? null,
      outputTokens: r.outputTokens ?? null,
      costUsd: r.costUsd ?? null,
      latencyMs: r.latencyMs ?? null,
      // Both of these were written on the live turn and dropped here, which
      // is why files and citations disappeared on reload.
      sources: r.sources && r.sources.length > 0 ? r.sources : undefined,
      attachments:
        r.attachments && r.attachments.length > 0
          ? r.attachments.map((a) => ({
              id: a.id,
              filename: a.filename,
              kind: a.kind,
              chars: a.chars,
            }))
          : undefined,
      // Only assistant turns can be rated, and only the caller's own rating
      // is theirs to see — the map is already scoped to this user.
      feedback: feedback?.get(r.id)?.rating ?? null,
    });
  }
  return out;
}

function rank(alias: string): number {
  const i = ALIAS_ORDER.indexOf(alias as (typeof ALIAS_ORDER)[number]);
  return i === -1 ? ALIAS_ORDER.length : i;
}

/**
 * The window end, in the customer's words.
 *
 * `wall.period` is already correct for BOTH clock models — the billing
 * period for every row since 0038 (`subscriptions.daily_quota` is FALSE), a
 * Tunis day for the one-off row an operator leaves on a daily quota. So this
 * formats whatever it was given and NEVER invents "today": the two-clock
 * trap is precisely labelling a monthly window as a daily one.
 */
function formatWindowEnd(end: Date | null): string | null {
  if (!end) return null;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Tunis',
  }).format(end);
}
