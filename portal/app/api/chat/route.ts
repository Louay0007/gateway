/**
 * POST /api/chat — the only inference path the browser can reach.
 *
 * The browser holds no credential: it sends a session cookie and an alias,
 * and this route mints/locates the org's gateway key server-side.
 *
 * THE ORDER OF THESE CHECKS IS THE DESIGN.
 *
 *   1. parse + validate the body (cheap, and a malformed body must not
 *      reach the quota wall);
 *   2. authenticate and resolve the org;
 *   3. `getAllowedModels` — the SAME wall `enforce_prompt_limits` pushes to
 *      the gateway, so this cannot allow something the gateway will refuse
 *      five minutes later, and cannot refuse something it would allow;
 *   4. conversation ownership (a 404, never a 403: probing must not
 *      distinguish "not yours" from "does not exist");
 *   5. only then touch the gateway.
 *
 * THE TRANSCRIPT IS REBUILT FROM ROWS, NOT TAKEN FROM THE CLIENT. The
 * browser used to POST the whole visible history and this route forwarded
 * it verbatim, so the stored rows were a log of what the client claimed.
 * Now the client sends ONE message and the context comes from `messages`:
 * a client cannot inject turns, replay another account's text, or bill
 * context that was never stored. `messages` in the body is accepted only
 * for a conversation that does not exist yet (there is nothing to rebuild
 * from) and is discarded as soon as the conversation has rows.
 *
 * STREAMING SHAPE. Success is `text/event-stream`; every failure BEFORE the
 * stream opens is the normal JSON envelope, because a client that gets SSE
 * headers cannot show an error. Frames:
 *
 *    data: {"conversationId","messageId"}   first, so the sidebar can move
 *    data: {"delta":"…"}                    one answer chunk
 *    data: {"reasoning":"…"}                deliberation, kept separate
 *    data: {"usage":{…}}                    final token/cost block
 *    data: {"finish":"stop"}                terminal
 *    data: {"error":{"message":…}}          mid-stream failure
 *
 * NO TIMEOUT ON THE UPSTREAM FETCH. lib/chat/gateway.ts explains why the
 * shared client would cut a generation at 30 s.
 *
 * ABORT IS NOT A FAILURE, AND DOES NOT CANCEL THE BILL. The turn already
 * happened at the gateway; the user just stopped reading. So the partial
 * text is persisted as `aborted` (honest) rather than discarded (data loss)
 * or marked complete (a lie). The upstream fetch IS aborted on disconnect,
 * which is what stops a closed tab from spending more tokens.
 */

import { z } from 'zod';

import { requireActiveOrg } from '@/lib/auth/authorize';
import { requireVerifiedEmail } from '@/lib/auth/verify-email';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { MINUTE, rateLimit } from '@/lib/api/ratelimit';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import { wallRefusal } from '@/lib/chat/wall';
import { reserveFreeChatTurn, refundFreeChatTurn, secondsUntilTunisMidnight } from '@/lib/chat/daily-quota';
import { getChatCredential, retireCredential, ChatKeyError } from '@/lib/chat/key';
import {
  streamChatCompletion,
  needsAnthropicWire,
  GatewayError,
  type GatewayStreamResult,
  type WireMessage,
} from '@/lib/chat/gateway';
import { splitAnthropicFrames, splitFrames } from '@/lib/chat/sse';
import { resolveSettings } from '@/lib/chat/settings';
import { defaultReasoningEffort } from '@/lib/chat/preset';
import {
  appendMessage,
  createConversation,
  finishMessage,
  getConversation,
  historyForModel,
  latestUserMessageId,
  supersedeLastAnswer,
} from '@/lib/chat/service';
import { loadInstructions } from '@/lib/chat/instructions';
import { promptMemories } from '@/lib/chat/memory';
import { extractMemories } from '@/lib/chat/memory-extract';
import { buildSystemPrompt, buildUserTurn, buildUserTurnParts } from '@/lib/chat/prompt';
import { createOutputStreamNormalizer, normalizeModelOutput } from '@/lib/chat/output';
import { repairIdentityAnswer, isIdentityQuestion } from '@/lib/chat/identity';
import { imageBlockFor } from '@/lib/chat/vision';
import { MAX_ATTACHMENTS } from '@/lib/chat/attachments';
import { getProject } from '@/lib/chat/projects';
import {
  searchQueryFrom,
  webSearch,
  webSearchConfigured,
} from '@/lib/chat/web-search';
import { and, eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/db';
import { attachments, messageAttachments } from '@/db/schema';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Byte cap on the whole outbound conversation.
 *
 * 2 MB is Caddy's default request cap; the chat route's own ceiling is
 * lower on purpose. A pasted log is legitimate; a pasted repository is not,
 * and the model would be billed for it either way.
 */
const MAX_MESSAGE_BYTES = 256 * 1024;

/** How many prior turns the model sees. Bounded: context is billed. */
const HISTORY_TURNS = 40;

const Body = z.object({
  conversationId: z.string().uuid().nullish(),
  alias: z.string().min(1).max(40),
  /** The new turn. Required; history is rebuilt server-side. */
  message: z.string().optional(),
  /**
   * Re-answer the LAST user turn instead of adding a new one.
   *
   * A regenerate that appended another user row would silently rewrite the
   * conversation (the same question twice, the model answering the second),
   * and every retry would add a metered row. This flag means "answer what
   * is already stored" — the original turn stays the single source.
   */
  regenerate: z.boolean().optional(),
  /**
   * Attachment ids uploaded this turn via POST /api/attachments.
   *
   * IDS, NOT BYTES: the file was already parsed once and stored as text, so
   * re-sending it here would mean re-uploading megabytes and re-parsing a
   * document the engine has already read. The server re-reads the rows under
   * org+user ownership, so an id from another tenant resolves to nothing.
   */
  attachmentIds: z
    .array(z.string().uuid())
    .max(MAX_ATTACHMENTS, `Attach at most ${MAX_ATTACHMENTS} files per message.`)
    .optional(),
  /**
   * Start a temporary chat: excluded from memory, search and sharing, and
   * purged by the retention job (audit #12).
   */
  temporary: z.boolean().optional(),
  /**
   * File a NEW conversation under this project. Ignored once the chat
   * exists — moving a chat is PUT /api/chat/conversations/:id/project, and
   * accepting it here for an existing row would be a second, unaudited
   * path to the same mutation.
   */
  projectId: z.string().uuid().nullish(),
  /**
   * Ask for a web search this turn. Absent means "use the chat's saved
   * setting", which is what a client should send.
   */
  webSearch: z.boolean().optional(),
  /**
   * Read the pages the search found, not only their summaries. Only
   * meaningful together with `webSearch`.
   */
  deepSearch: z.boolean().optional(),
  /**
   * Deprecated: accepted for a conversation that does not exist yet only.
   * A client that still sends it is not broken, it is just ignored once
   * there are rows to rebuild from.
   */
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant', 'system']),
        content: z.string(),
      }),
    )
    .max(200)
    .optional(),
});

export async function POST(request: Request): Promise<Response> {
  // Entry timestamp for the latency split recorded on the assistant row:
  // preflightMs (everything above the upstream fetch) and ttftMs (entry →
  // first streamed delta/reasoning) are only knowable against this anchor.
  // Before this instrumentation the stored latency excluded every
  // millisecond the user spent waiting on us rather than the model.
  const requestStartedAt = Date.now();
  let parsed: z.infer<typeof Body>;
  try {
    parsed = Body.parse(await request.json());
  } catch {
    return jsonError('validation', 'That message could not be read. Try again.');
  }

  // A new turn may arrive as `message` (current client) or as the last user
  // entry of a legacy `messages` array. Both normalise to one string.
  const legacy = parsed.messages ? [...parsed.messages].reverse().find((m) => m.role === 'user') : undefined;
  const userText = (parsed.message ?? legacy?.content ?? '').trim();
  const regenerate = parsed.regenerate === true;
  if (!userText && !regenerate) {
    return jsonError('validation', 'Type a message first.');
  }

  const bytes = Buffer.byteLength(userText, 'utf8');
  if (bytes > MAX_MESSAGE_BYTES) {
    return jsonError(
      'validation',
      `That message is ${Math.round(bytes / 1024)} KB. The limit is ${
        MAX_MESSAGE_BYTES / 1024
      } KB — try shortening what you paste.`,
    );
  }

  let ctx: Awaited<ReturnType<typeof requireActiveOrg>>;
  try {
    ctx = await requireActiveOrg();
  } catch (e) {
    return errorResponse(e);
  }

  // §6.3: chat spends real upstream tokens, so an unverified address must
  // not reach it. Before social sign-in every account had been through our
  // own emailed link or was grandfathered; a provider can now hand us an
  // address IT has not verified, which is not proof the person can receive
  // mail at it. Same 403 copy as keys and checkout.
  try {
    await requireVerifiedEmail(ctx.userId);
  } catch (e) {
    return errorResponse(e);
  }

  // ── Burst throttle. NOT a token budget — the wall below is the budget.
  // This stops one client from opening 60 parallel streams: each turn
  // holds a gateway key and a socket, and a loop is cheaper than a
  // conversation. 30 a minute is far above a human typing pace.
  const throttle = await rateLimit(`chat:user:${ctx.userId}`, { max: 30, windowMs: MINUTE });
  if (!throttle.allowed) {
    return jsonError('rate_limited', 'That is a lot of messages at once. Give it a second.', {
      'Retry-After': String(throttle.retryAfterSeconds),
    });
  }

  // ── The wall and ownership, in parallel. Not a second computation: the
  // same function the job uses. The two reads are independent (both key off
  // the session's org+user), so they overlap instead of queueing; the CHECK
  // order is unchanged — a wall refusal still answers before a 404, exactly
  // as when they ran sequentially.
  let conversationId = parsed.conversationId ?? null;
  const [wall, owned] = await Promise.all([
    getAllowedModels(ctx.orgId, ctx.userId),
    conversationId
      ? getConversation({
          organizationId: ctx.orgId,
          userId: ctx.userId,
          conversationId,
        })
      : Promise.resolve(null),
  ]);
  const refused = wallRefusal(wall, parsed.alias);
  if (refused) return refused;

  // ── Ownership. A 404 for both "missing" and "not yours".
  // Kept in the outer scope: the capability layer reads `temporary` and
  // `projectId` from it long after the ownership check.
  if (conversationId && !owned) {
    return jsonError('not_found', 'That conversation is no longer available.');
  }
  const conversationSettings: unknown = owned?.settings ?? null;

  // ── Temporary mode, resolved BEFORE anything is written: a chat marked
  // temporary must be created temporary, not flipped afterwards. An
  // existing chat is authoritative over the request — a client cannot mark
  // somebody's saved conversation private by sending a flag.
  const isTemporary = owned ? owned.temporary : parsed.temporary === true;

  // ── Settings and the free meter, in parallel. Three layers merged; the
  // server applies them, the client only ever sees its own values echoed
  // back. Neither depends on the other, so they overlap.
  //
  // ── The free tier's daily meter (0066). Reserved AFTER ownership and the
  // wall (so a 404 or a bad body never costs a message) but BEFORE the
  // credential and the upstream call. Refunded if the turn produces no
  // answer. Paid and trial accounts carry `limit: 0` here and are never
  // walled by it — their chat is unlimited (paid) or metered by prompts.
  //
  // A REGENERATE does not spend a second message: it re-answers the same
  // human turn, so its reservation is skipped entirely (and the earlier
  // reservation for that turn already counted it). Charging again would
  // make one typed question use two of a free user's 30 a day.
  const freeLimit =
    wall.kind === 'free' && wall.dailyChat && wall.dailyChat.limit > 0 && !regenerate
      ? wall.dailyChat.limit
      : 0;
  const dailyPromise =
    freeLimit > 0 ? reserveFreeChatTurn(ctx.userId, freeLimit) : Promise.resolve(null);
  let settings: Awaited<ReturnType<typeof resolveSettings>>;
  let daily: Awaited<ReturnType<typeof reserveFreeChatTurn>> | null = null;
  try {
    [settings, daily] = await Promise.all([
      resolveSettings({
        userId: ctx.userId,
        alias: parsed.alias,
        conversationSettings,
      }),
      dailyPromise,
    ]);
  } catch (e) {
    // The reservation may have committed while settings failed (Promise.all
    // rejects without handing back the resolved half). Settle the promise
    // we still hold and refund it, or the user pays a free message for a
    // turn that never reached the model.
    const settled = await dailyPromise.catch(() => null);
    if (settled?.allowed) await refundFreeChatTurn(ctx.userId).catch(() => {});
    throw e;
  }
  let reservedFreeTurn = false;
  if (daily) {
    if (!daily.allowed) {
      return jsonError(
        'rate_limited',
        `You've used today's ${daily.limit} free messages. They reset at midnight Tunis time — upgrade for unlimited chat and API access.`,
        { 'Retry-After': String(secondsUntilTunisMidnight()) },
      );
    }
    reservedFreeTurn = true;
  }

  // ── The credential. Minted on first ever chat for this org.
  let credential;
  try {
    credential = await getChatCredential({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      models: wall.entitled,
    });
  } catch (e) {
    if (e instanceof ChatKeyError) {
      // No stream opened, so a reserved free turn must be given back.
      if (reservedFreeTurn) await refundFreeChatTurn(ctx.userId);
      return jsonError(e.code === 'payment_required' ? 'payment_required' : 'upstream', e.message);
    }
    if (reservedFreeTurn) await refundFreeChatTurn(ctx.userId);
    throw e;
  }

  // ── Persist the user's turn FIRST. If the gateway then fails, the
  // conversation still contains what was asked, which is what lets the user
  // retry without retyping.
  if (!conversationId) {
    // The body names the project, so it must clear the same ownership check
    // the move endpoint makes. The foreign key alone would happily accept
    // another tenant's project id and apply THEIR instructions to this chat.
    const projectId =
      parsed.projectId && (await getProject({ organizationId: ctx.orgId, userId: ctx.userId, projectId: parsed.projectId }))
        ? parsed.projectId
        : null;
    const created = await createConversation({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      alias: parsed.alias,
      firstMessage: userText,
      temporary: isTemporary,
      projectId,
    });
    conversationId = created.id;
  }

  if (regenerate && !parsed.conversationId) {
    return jsonError('validation', 'There is no previous turn to regenerate.');
  }

  // Start the history read NOW, while the capability layer and any web
  // search run: the rows it needs cannot change under a non-regenerate turn
  // (this turn's user row is appended later, and historyForModel reads only
  // complete/aborted rows, so it never sees the new turn either way). A
  // regenerate cannot overlap — `supersedeLastAnswer` must land first, below.
  // The no-op catch keeps an early exit between here and the await from
  // surfacing as an unhandled rejection; the awaited promise still throws.
  const historyPromise = regenerate ? null : historyForModel(conversationId, HISTORY_TURNS);
  historyPromise?.catch(() => {});

  // The context the model sees: stored rows plus this turn. Rebuilt after
  // the row is written so the two can never disagree.
  // ── The capability layer, assembled in one place so the prompt and the
  // stored row cannot disagree about what the model was told.
  //
  // Everything read here is scoped to this user: memories by `user_id`,
  // custom instructions by `user_id`, the project by `user_id`. A temporary
  // chat opts out of all of it — a chat the user asked not to be saved must
  // not read the dossier either, not merely decline to write one.
  const [instructions, memories, attachedFiles, projectContext] = await Promise.all([
    isTemporary ? Promise.resolve({ aboutUser: '', responseStyle: '' }) : loadInstructions(ctx.userId),
    isTemporary ? Promise.resolve([]) : promptMemories(ctx.userId),
    resolveAttachments(ctx.orgId, ctx.userId, parsed.attachmentIds ?? []),
    resolveProject(owned?.projectId ?? null, ctx.orgId, ctx.userId),
  ]);

  // ── Web search (audit #2). Runs BEFORE the model call because the
  // results are part of the prompt, not a tool the model invokes. That is
  // the whole design difference: this deployment has no tool-call loop, and
  // inventing one unprompted would be an unmetered second path.
  const wantsSearch = parsed.webSearch ?? settings.webSearch ?? false;
  // `deep` is the same toggle with a different question: read the pages, not
  // just the index. It costs a few seconds and a few thousand tokens, so it
  // is a separate switch rather than the default.
  const deepSearch = parsed.deepSearch ?? false;
  // No fixed result count here. `webSearch` sizes the request to what the
  // provider can actually serve (20 for Brave and Tavily, the full page for
  // SearXNG) — the old `deepSearch ? 8 : 5` asked for five results while the
  // backend was returning 44, so the product paid for a search and threw
  // away most of it. A deep search still reads fewer pages, because each one
  // is a live fetch.
  const searchOutcome =
    wantsSearch && userText && !regenerate && webSearchConfigured()
      ? await webSearch(searchQueryFrom(userText), undefined, deepSearch)
      : null;
  const webResults = searchOutcome?.ok ? searchOutcome.results : [];

  const systemPrompt = buildSystemPrompt({
    alias: parsed.alias,
    aboutUser: instructions.aboutUser,
    responseStyle: instructions.responseStyle,
    memories,
    projectName: projectContext?.name,
    projectInstructions: projectContext?.instructions,
    chatSystemPrompt: settings.systemPrompt,
    // Resolved here, not in the builder, because the builder is pure and
    // must not know a settings shape. `off` is a user's explicit no and is
    // passed through as-is; absent lets the turn's shape decide.
    ponytail: settings.codingStyle,
    userText,
    attachments: attachedFiles.map((f) => ({
      filename: f.filename,
      kind: f.kind,
      chars: f.text.length,
      truncated: f.truncated,
      pixels: f.kind === 'image' && f.bytes !== null,
    })),
    webSearch:
      webResults.length > 0
        ? { query: userText.slice(0, 200), results: webResults.length, deep: deepSearch }
        : undefined,
  });

  // Retire the answer being replaced BEFORE the context is rebuilt, and
  // before the new row exists.
  //
  // WHY HERE AND NOT LOWER. `historyForModel` filters superseded rows, so
  // running it FIRST handed back a transcript whose last turn was the
  // assistant message being replaced. Two consequences, both fatal to
  // regenerate: the guard below saw `last.role !== 'user'` and answered
  // "There is no previous turn to regenerate" for EVERY request, so the
  // button could never work; and had the guard passed, the model would
  // have been asked to continue from its own discarded reply.
  //
  // Retiring first also keeps the crash guarantee the old placement was
  // protecting: a failure between here and the new row leaves one answer
  // visible, not zero.
  if (regenerate) await supersedeLastAnswer(conversationId);

  const prior = await (historyPromise ?? historyForModel(conversationId, HISTORY_TURNS));

  // What the model is actually answering. A regenerate carries no new text,
  // so the question is the last stored user turn. Identity repair follows
  // THIS and not `userText`, or a regenerated "what model are you?" would
  // stream the leak through unrepaired.
  const answeredText =
    userText ||
    [...prior]
      .reverse()
      .filter((m) => m.role === 'user')
      .map((m) => (typeof m.content === 'string' ? m.content : ''))
      .find((t) => t.length > 0) ||
    '';

  const contextMessages: WireMessage[] = [];
  if (systemPrompt) {
    contextMessages.push({ role: 'system', content: systemPrompt });
  }
  contextMessages.push(...prior);
  if (regenerate) {
    // The stored history already ends with the user turn being re-answered.
    // Sending it twice would ask the model to reply to the same sentence
    // twice in a row, which reads as a glitch to the model too.
    const last = prior[prior.length - 1];
    if (!last || last.role !== 'user') {
      return jsonError('validation', 'There is no previous turn to regenerate.');
    }
  } else {
    // The turn the MODEL sees carries the extracted file text and the web
    // results, wrapped so untrusted content reads as data. The row stored
    // below keeps only what the user typed, so the transcript shows their
    // message and the files as chips rather than a wall of PDF text.
    //
    // An image travels as a picture, not as text, so the turn becomes
    // content parts. That in turn forces the Anthropic wire format — see
    // lib/chat/gateway.ts `needsAnthropicWire`.
    const hasImageBytes = attachedFiles.some((f) => f.kind === 'image' && f.bytes);
    contextMessages.push({
      role: 'user',
      content: hasImageBytes
        ? buildUserTurnParts({
            text: userText,
            attachments: attachedFiles.map((f) => ({
              filename: f.filename,
              kind: f.kind,
              text: f.text,
              truncated: f.truncated,
              image: imageBlockFor(f.filename, f.bytes),
            })),
            webResults,
          })
        : buildUserTurn({
            text: userText,
            attachments: attachedFiles.map((f) => ({
              filename: f.filename,
              kind: f.kind,
              text: f.text,
              truncated: f.truncated,
            })),
            webResults,
          }),
    });
  }

  // A regenerate answers the EXISTING last user turn, so its prompt identity
  // is that row's id — not a fresh body hash. Using null here made every
  // regenerate a new `sha256(bodyPrefix)` prompt_id: the ledger counted the
  // same human message a second time, and a free user lost a daily message
  // for a retry. `latestUserMessageId` reads the row the model is answering.
  const regenerateTurnId = regenerate ? await latestUserMessageId(conversationId) : null;

  const userMessageId = regenerate
    ? null
    : await appendMessage({
        conversationId,
        role: 'user',
        content: userText,
      });

  // Link the files to the turn that used them. Written after the message
  // exists because the join needs its id; a failure here must not fail the
  // turn (the model already has the text), so it is not awaited into the
  // error path.
  if (userMessageId && attachedFiles.length > 0) {
    // NOT awaited, deliberately: both writes are best-effort bookkeeping
    // (already .catch-swallowed — a failure costs a diagnostic, never the
    // turn) and every millisecond spent here is a millisecond before the
    // first token. The char count explains a large `input_tokens` value
    // later: 50k tokens on a two-line question is only confusing if you
    // cannot see that a 180k-character PDF went with it.
    void linkAttachments(userMessageId, attachedFiles).catch(() => {});
    void recordAttachmentChars(userMessageId, attachedFiles).catch(() => {});
  }

  const assistantId = await appendMessage({
    conversationId,
    role: 'assistant',
    content: '',
    model: parsed.alias,
    status: 'streaming',
  });

  const startedAt = Date.now();

  // The upstream body must be tied to the CLIENT's lifetime, not the
  // route's: a closed tab should stop spending money immediately.
  const upstreamAbort = new AbortController();
  request.signal.addEventListener('abort', () => upstreamAbort.abort(), { once: true });

  let upstream: GatewayStreamResult;
  try {
    upstream = await openStream({
      gatewayKey: credential.gatewayKey,
      alias: parsed.alias,
      organizationId: ctx.orgId,
      userId: ctx.userId,
      entitled: wall.entitled,
      messages: contextMessages,
      // The typed message's row id: one prompt, even if this turn is retried
      // without its images. On a regenerate the id is the EXISTING user row
      // (`regenerateTurnId`), so the retry collapses onto the original prompt
      // instead of minting a second one.
      turnKey: userMessageId ?? regenerateTurnId,
      settings,
      signal: upstreamAbort.signal,
    });
  } catch (e) {
    const message =
      e instanceof GatewayError
        ? e.message
        : 'The gateway could not complete the request. Try again in a moment.';
    if (!(e instanceof GatewayError)) {
      log.error('chat: unexpected gateway failure', {
        organizationId: ctx.orgId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    // The turn produced no answer, so it must not cost a free user one of
    // their daily messages.
    if (reservedFreeTurn) await refundFreeChatTurn(ctx.userId);
    await finishMessage({ messageId: assistantId, content: '', status: 'error', error: message });
    return jsonError('upstream', message);
  }

  const stream = relayStream({
    upstream: upstream.body,
    downstreamAbort: upstreamAbort,
    assistantId,
    conversationId,
    userMessageId,
    gatewayRequestId: upstream.requestId,
    headerCostUsd: upstream.costUsd,
    startedAt,
    requestStartedAt,
    upstreamStartedAt: startedAt,
    // Which dialect the body above is written in. The gateway picks it, so
    // the relay must not guess: an image turn streams Anthropic frames and
    // the OpenAI parser reads none of them — a blank answer with no error.
    // Read from the result, NOT recomputed: an image turn the upstream
    // rejected is retried without its pictures, and the retried body is
    // still Anthropic's dialect even though no image part is left to infer
    // it from.
    anthropicWire: upstream.wire === 'anthropic',
    // The pages this turn actually read. Emitted as a frame AND stored on
    // the row, so a reopened conversation shows the same citations as the
    // live one — a Sources panel that vanishes on reload is a footnote to
    // nothing.
    sources:
      webResults.length > 0
        ? webResults.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet }))
        : null,
    // A regenerate re-asks the same last question, so the classification
    // follows the text actually being answered, not the new (empty) turn.
    identity: isIdentityQuestion(answeredText) ? { alias: parsed.alias } : null,
    // A temporary chat teaches the system nothing, and a regenerate has no
    // new user text to learn from.
    memory:
      isTemporary || regenerate || !userText
        ? null
        : {
            organizationId: ctx.orgId,
            userId: ctx.userId,
            alias: parsed.alias,
            gatewayKey: credential.gatewayKey,
            userText,
          },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      // No store: a cached stream would replay one user's answer to another.
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      // Tells every buffering proxy in the chain (Caddy included) to pass
      // bytes through as they arrive. Without it the user sees one chunk.
      'X-Accel-Buffering': 'no',
    },
  });
}

/**
 * Open the gateway stream, rotating the chat key once on a 401.
 *
 * A 401 means OUR credential is stale — a key revoked from the console, a
 * LiteLLM reset, a re-provisioned team. Retrying once after re-minting is
 * the difference between "the product is broken" and a five-second delay,
 * and the key is per org so the second attempt fixes every member.
 */
async function openStream(input: {
  /** Already read once by the caller; re-reading would be a second query. */
  gatewayKey: string;
  alias: string;
  organizationId: string;
  userId: string;
  entitled: string[];
  messages: WireMessage[];
  settings: {
    temperature?: number;
    maxOutputTokens?: number;
    reasoningEffort?: string;
  };
  /** The `messages.id` of the turn being answered — the prompt's identity. */
  turnKey?: string | null;
  signal: AbortSignal;
}): Promise<GatewayStreamResult> {
  const attempt = async (gatewayKey: string) =>
    streamChatCompletion({
      alias: input.alias,
      gatewayKey,
      messages: input.messages,
      // Stable across the image fallback, unlike the body.
      turnKey: input.turnKey,
      temperature: input.settings.temperature,
      maxOutputTokens: input.settings.maxOutputTokens,
      // Absent means the per-surface default: `minimal` on every alias
      // (lib/chat/preset.ts `defaultReasoningEffort`) — reasoning is off by
      // default across the product; `minimal` is this upstream's floor.
      reasoningEffort: input.settings.reasoningEffort ?? defaultReasoningEffort(input.alias),
      signal: input.signal,
    });

  try {
    return await attempt(input.gatewayKey);
  } catch (e) {
    if (!(e instanceof GatewayError) || e.status !== 401) throw e;
    const retired = await retireCredential(input.organizationId);
    if (!retired) throw e;
    const rotated = await getChatCredential({
      organizationId: input.organizationId,
      userId: input.userId,
      models: input.entitled,
    });
    log.warn('chat: rotated the gateway key after a 401', { organizationId: input.organizationId });
    return attempt(rotated.gatewayKey);
  }
}

/**
 * Translate the gateway's SSE into ours while accumulating the text.
 *
 * WHY NOT PIPE THE BODY THROUGH. The bytes have to be inspected anyway to
 * know what to persist and where the turn ended, and a pipe would send the
 * user frames containing upstream model names and usage objects they have
 * no business seeing. Parsing here is what keeps the contract ours.
 *
 * The final `finish` frame carries the assistant message id, so the client
 * can navigate to `/chat/[id]` on a brand-new conversation without a second
 * round trip.
 */
function relayStream(input: {
  upstream: ReadableStream<Uint8Array>;
  downstreamAbort: AbortController;
  assistantId: string;
  conversationId: string;
  userMessageId: string | null;
  gatewayRequestId: string | null;
  headerCostUsd: number | null;
  startedAt: number;
  /** Handler entry (POST /api/chat) — the anchor for preflightMs/ttftMs. */
  requestStartedAt: number;
  /** Moment the upstream fetch opened — preflight ends here. */
  upstreamStartedAt: number;
  /** The stream is Anthropic's `/v1/messages` dialect, not chat completions. */
  anthropicWire: boolean;
  /**
   * Third-party pages consulted this turn. Stored on the row's `meta` so the
   * Sources panel survives a reload, and sent as one frame so the live turn
   * does not have to wait for the answer to show what it read.
   */
  sources: { title: string; url: string; snippet: string }[] | null;
  /**
   * Set when the user asked what the assistant is.
   *
   * A leaked vendor name cannot be repaired once it is on screen, so these
   * turns hold the text back and send it as ONE delta after the upstream
   * finishes — see `repairIdentityAnswer`. Reasoning still streams, so the
   * turn does not look frozen.
   */
  identity: { alias: string } | null;
  /**
   * Everything extraction needs, so the memory pass can run AFTER the answer
   * is delivered. Passed as data rather than closed over the request scope:
   * the stream outlives the route handler, and a captured `request` would
   * keep the whole body alive for the life of the connection.
   */
  memory?: {
    organizationId: string;
    userId: string;
    alias: string;
    gatewayKey: string;
    userText: string;
  } | null;
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = input.upstream.getReader();

  let rawText = '';
  let text = '';
  let reasoning = '';
  // Identity turns hold the whole answer, so they normalise at the end; every
  // other turn streams through this so the live delta stream and the stored
  // row carry the same normalised text.
  const normalizer = input.identity ? null : createOutputStreamNormalizer();
  let finishReason: string | null = null;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let cachedTokens: number | null = null;
  let streamCostUsd: number | null = null;
  let buffer = '';
  let closed = false;
  /** First delta/reasoning event — rendered as ttftMs against request entry. */
  let firstEventAt: number | null = null;

  const frame = (payload: unknown) => encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);

  /** Persist exactly once, whichever path got us here. */
  const finish = async (status: 'complete' | 'error' | 'aborted', error?: string) => {
    if (closed) return;
    closed = true;
    await finishMessage({
      messageId: input.assistantId,
      content: text,
      reasoning: reasoning || null,
      status,
      error: error ?? null,
      latencyMs: Date.now() - input.startedAt,
      gatewayRequestId: input.gatewayRequestId,
      inputTokens,
      outputTokens,
      // The header is authoritative for what THIS call cost; the stream
      // block is the fallback. Neither is the customer price — that is
      // `collect_usage`'s job, which backfills `cost_usd` on this row.
      costUsd: null,
      meta: {
        ...(finishReason ? { finishReason } : {}),
        ...(streamCostUsd !== null ? { upstreamCostUsd: streamCostUsd } : {}),
        // `input_tokens` holds FRESH input, which on a cached conversation
        // is a fraction of the prompt. The cached prefix is stored beside
        // it so the prompt size stays recoverable after a reload; without
        // it a 297k-token turn reads back as 518 tokens.
        ...(cachedTokens !== null ? { cachedTokens } : {}),
        // Latency split (2026-12-13): preflight is everything before the
        // upstream fetch; ttft is handler-entry → first streamed event, the
        // number a user actually feels. `latency_ms` (total, above) minus
        // ttft is decode. Absent ttft on an errored-before-first-token turn
        // is honest: there was no first token.
        preflightMs: input.upstreamStartedAt - input.requestStartedAt,
        ...(firstEventAt !== null ? { ttftMs: firstEventAt - input.requestStartedAt } : {}),
        ...(input.headerCostUsd !== null ? { headerCostUsd: input.headerCostUsd } : {}),
        ...(reasoning ? { reasoningChars: reasoning.length } : {}),
        // The Sources panel reads these back on reload. `sources` lives in
        // `meta` rather than its own table because it is per-turn telemetry
        // about a turn that already has a row — one jsonb key, no join, and
        // no migration for a shape only this surface renders.
        ...(input.sources && input.sources.length > 0 ? { sources: input.sources } : {}),
      },
    }).catch((e) => {
      log.error('chat: could not persist assistant message', {
        messageId: input.assistantId,
        error: e instanceof Error ? e.message : String(e),
      });
    });
  };

  const usageFrame = () => {
    const cost = streamCostUsd ?? input.headerCostUsd;
    if (inputTokens === null && outputTokens === null && cost === null) return null;
    return frame({
      usage: {
        inputTokens,
        outputTokens,
        ...(cachedTokens !== null ? { cachedTokens } : {}),
        costUsd: cost,
      },
    });
  };

  return new ReadableStream<Uint8Array>({
    // A pump, not a chained pipe: the bytes must be parsed to know what to
    // persist, and a pipe would forward upstream model names and usage
    // objects the customer has no business seeing.
    async start(controller) {
      // The ids go out FIRST, so the sidebar can show a brand-new
      // conversation while the answer is still arriving.
      controller.enqueue(
        frame({
          conversationId: input.conversationId,
          messageId: input.assistantId,
          userMessageId: input.userMessageId,
        }),
      );

      // What this turn read, before the first token. A Sources panel that
      // waited for the answer would be the last thing the reader sees on a
      // long reply, when it is most useful as an up-front signal that the
      // model went and looked something up rather than answering from
      // memory.
      if (input.sources && input.sources.length > 0) {
        controller.enqueue(frame({ sources: input.sources }));
      }

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const { events, remainder } = input.anthropicWire
            ? splitAnthropicFrames(buffer)
            : splitFrames(buffer);
          // Keeping the remainder is what stops a token being dropped when
          // the network cuts a frame in half.
          buffer = remainder;

          for (const event of events) {
            if (firstEventAt === null && (event.delta || event.reasoning)) {
              firstEventAt = Date.now();
            }
            if (event.error) {
              await finish('error', event.error);
              controller.enqueue(frame({ error: { message: event.error } }));
              controller.close();
              return;
            }
            if (event.delta) {
              rawText += event.delta;
              // Identity turns hold the text until the end: see
              // `repairIdentityAnswer`. Every other turn streams as it
              // always has — through the normaliser, which holds back a
              // possible `<invoke`/`</parameter` prefix and rewrites a
              // model-emitted tool call into one fenced block.
              if (!input.identity) {
                const shown = normalizer ? normalizer.push(event.delta) : event.delta;
                if (shown) {
                  text += shown;
                  controller.enqueue(frame({ delta: shown }));
                }
              }
            }
            if (event.reasoning) {
              reasoning += event.reasoning;
              controller.enqueue(frame({ reasoning: event.reasoning }));
            }
            if (event.finishReason) finishReason = event.finishReason;
            if (event.usage) {
              if (event.usage.inputTokens !== null) inputTokens = event.usage.inputTokens;
              if (event.usage.outputTokens !== null) outputTokens = event.usage.outputTokens;
              if (event.usage.cachedTokens !== undefined) cachedTokens = event.usage.cachedTokens;
              if (event.usage.costUsd !== null) streamCostUsd = event.usage.costUsd;
            }
          }
        }

        // ── Output normalisation, then identity repair, exactly once,
        // before anything is persisted.
        //
        // `text` is what the customer sees AND what goes into the row and
        // the memory pass. A model-emitted `<invoke>` tool call becomes one
        // fenced block here so the preview panel can render it and the
        // transcript never shows raw XML; and the identity replacement
        // lands here rather than in a frame alone so a reload shows the
        // same corrected answer.
        if (normalizer) {
          const tail = normalizer.flush();
          if (tail) {
            text += tail;
            controller.enqueue(frame({ delta: tail }));
          }
        }
        if (input.identity) {
          const repaired = repairIdentityAnswer(
            normalizeModelOutput(rawText),
            input.identity.alias,
            true,
          );
          if (repaired !== null) {
            text = repaired;
            controller.enqueue(frame({ delta: repaired }));
          } else {
            text = normalizeModelOutput(rawText);
            controller.enqueue(frame({ delta: text }));
          }
        }

        await finish('complete');

        // Memory extraction runs AFTER the answer is on screen, and is not
        // awaited into the response. It is a second metered call (same
        // gateway, same key — never an unmetered path), so its cost is the
        // price of memory; making the user wait for it would be paying it
        // twice, once in tokens and once in latency.
        if (input.memory && text.trim().length > 0) {
          void extractMemories({
            organizationId: input.memory.organizationId,
            userId: input.memory.userId,
            conversationId: input.conversationId,
            userText: input.memory.userText,
            assistantText: text,
            alias: input.memory.alias,
            gatewayKey: input.memory.gatewayKey,
          });
        }

        const usage = usageFrame();
        if (usage) controller.enqueue(usage);
        controller.enqueue(
          frame({
            finish: finishReason === 'length' ? 'length' : 'stop',
            messageId: input.assistantId,
            reasoning: reasoning || undefined,
          }),
        );
        controller.close();
      } catch (e) {
        // A client disconnect surfaces here as an abort. Not a failure: the
        // user pressed stop or closed the tab, and the partial answer is
        // still theirs to read.
        if (input.downstreamAbort.signal.aborted) {
          await finish('aborted');
          try {
            controller.close();
          } catch {
            /* the consumer already closed it */
          }
          return;
        }
        const message = 'The answer stopped early. Try again.';
        log.error('chat: stream failed', {
          messageId: input.assistantId,
          error: e instanceof Error ? e.message : String(e),
        });
        await finish('error', message);
        try {
          controller.enqueue(frame({ error: { message } }));
          controller.close();
        } catch {
          /* the consumer already closed it */
        }
      }
    },

    async cancel() {
      // The consumer went away: stop generating so a closed tab does not
      // keep spending, and keep whatever text arrived.
      input.downstreamAbort.abort();
      await reader.cancel().catch(() => {});
      await finish('aborted');
    },
  });
}

/** An attachment as the prompt layer needs it: text, pixels, and any cut. */
interface ResolvedAttachment {
  id: string;
  filename: string;
  kind: string;
  text: string;
  truncated: boolean;
  /** Present only for an image whose bytes are stored and sendable. */
  bytes: Uint8Array | null;
}

/**
 * Load the attachments the client claims to have uploaded.
 *
 * The ids come from the REQUEST, so they are re-read under
 * `organization_id` AND `user_id` — an id belonging to another tenant
 * resolves to nothing rather than to their file. The order the client sent
 * is preserved by re-sorting on the input list, because "the second
 * spreadsheet I attached" is what the user means.
 *
 * A missing row is silently dropped: an attachment deleted between upload
 * and send should cost the user that file, not the whole turn.
 */
async function resolveAttachments(
  organizationId: string,
  userId: string,
  ids: string[],
): Promise<ResolvedAttachment[]> {
  if (ids.length === 0) return [];

  // `inArray`, not a hand-built `ARRAY[...]`: interpolating a JS array into
  // `sql` yields one parameter and Postgres rejects it (see
  // lib/auth/throttle.ts), while building the literal by hand would put
  // request-supplied strings into SQL text. The builder parameterises each
  // id.
  const rows = await db
    .select({
      id: attachments.id,
      filename: attachments.filename,
      kind: attachments.kind,
      text: attachments.extractedText,
      truncated: attachments.truncated,
      bytes: attachments.contentBytes,
    })
    .from(attachments)
    .where(
      and(
        inArray(attachments.id, ids),
        eq(attachments.organizationId, organizationId),
        eq(attachments.userId, userId),
      ),
    );

  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: ResolvedAttachment[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (!row) continue;
    out.push({
      id: row.id,
      filename: row.filename,
      kind: row.kind,
      text: row.text,
      truncated: row.truncated,
      // `bytea` comes back as a Buffer from the pg driver; a row with no
      // stored pixels (every text file, and any image from before 0034)
      // stays null so the prompt can say so rather than sending nothing.
      bytes: row.bytes ? new Uint8Array(row.bytes) : null,
    });
  }
  return out;
}

/** The project a conversation belongs to, or null. Ownership is in the query. */
async function resolveProject(
  projectId: string | null,
  organizationId: string,
  userId: string,
): Promise<{ name: string; instructions: string } | null> {
  if (!projectId) return null;
  const project = await getProject({ organizationId, userId, projectId });
  if (!project) return null;
  // A project with no instructions adds nothing to the prompt, so it is
  // treated as absent rather than as an empty section.
  if (!project.instructions.trim()) return null;
  return { name: project.name, instructions: project.instructions };
}

/**
 * Attach the files to the turn that used them.
 *
 * `positions` preserves the order the user attached them, which is the only
 * thing the join row carries beyond the link. `ON CONFLICT DO NOTHING` makes
 * a retried send idempotent instead of a primary-key error.
 */
async function linkAttachments(
  messageId: string,
  files: ResolvedAttachment[],
): Promise<void> {
  if (files.length === 0) return;
  await db
    .insert(messageAttachments)
    .values(
      files.map((f, position) => ({
        messageId,
        attachmentId: f.id,
        position,
      })),
    )
    .onConflictDoNothing();
}

/**
 * Record how much extracted text this turn carried.
 *
 * Best-effort, like `linkAttachments`: the model already has the text and
 * the answer is already being generated. A failure here costs a diagnostic
 * number, not the turn.
 */
async function recordAttachmentChars(
  messageId: string,
  files: ResolvedAttachment[],
): Promise<void> {
  const chars = files.reduce((sum, f) => sum + f.text.length, 0);
  await db.execute(sql`
    UPDATE messages SET attachment_chars = ${chars} WHERE id = ${messageId}::uuid
  `);
}
