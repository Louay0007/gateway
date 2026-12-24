/**
 * The only place the portal POSTs an inference request.
 *
 * WHY NOT `lib/agentgateway/client.ts` `call()`. That helper is built for
 * management calls and sets `AbortSignal.timeout(30_000)`. A management
 * endpoint answers in milliseconds; a four-minute generation does not, and
 * the 30-second cap would sever the stream mid-sentence with no error the
 * user could act on. This file opens its own `fetch` with no timeout and
 * passes the body through as a raw `ReadableStream`.
 *
 * WHY `:4000` AND NOT THE AUTH EDGE. `edge/server.mjs` exists to rewrite
 * `zn-` → `sk-`. An internal caller already holds the `sk-` form, so going
 * through the edge would add a hop and a rewriting rule for nothing.
 *
 * WHY NOT UPSTREAM DIRECTLY. Metering, the token wall and the spend ceiling
 * all live in LiteLLM. A direct upstream call would be unmetered by
 * construction — the exact failure the edge exists to prevent.
 *
 * THIN ON PURPOSE, like `lib/keys/gateway.ts`: every decision (which alias,
 * whether it is allowed, what gets persisted) is made by the caller. This
 * translates our vocabulary into the gateway's and back, and nothing else.
 */

import { AGW_BASE } from '@/lib/agentgateway/endpoint';
import { log } from '@/lib/log';
import { promptIdentity, userMessagesHeader, USER_MESSAGES_HEADER } from '@/lib/chat/prompt-id';
import type { ContentPart } from '@/lib/chat/vision';

/**
 * A message as either wire format takes it.
 *
 * `content` is a string for the overwhelming majority of turns. It becomes
 * an array of parts when the turn carries an image, because pixels cannot
 * travel as text — see lib/chat/vision.ts for why that also forces the
 * Anthropic wire format for this turn.
 */
export interface WireMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | ContentPart[];
}

export interface GatewayStreamRequest {
  /** `fast | smart | frontier` — the alias, straight into `model`. */
  alias: string;
  /** `sk-` plaintext from lib/chat/key.ts. Never logged, never returned. */
  gatewayKey: string;
  messages: WireMessage[];
  /**
   * Per-turn overrides from `lib/chat/settings.ts`. Omitted when the plan
   * has no preset: the deployment's own defaults (max effort, low
   * temperature — config/litellm.yaml) must win over an empty object, and
   * sending `temperature: undefined` would serialise as absent anyway.
   */
  temperature?: number;
  maxOutputTokens?: number;
  /**
   * `reasoning_effort` passthrough (audit #14). LiteLLM accepts the
   * provider-native spelling, so this is forwarded unchanged rather than
   * translated — the config pins a floor, and a value the deployment
   * forbids is the gateway's to reject, not ours to guess at.
   */
  reasoningEffort?: string;
  /**
   * Override where the request is sent, defaulting to the internal LiteLLM
   * port.
   *
   * WHY THIS EXISTS. `gatewayKey` is normally an `sk-` credential minted by
   * `lib/chat/key.ts`, so the internal port understands it. A route that
   * forwards a CUSTOMER's `zn-` key cannot use that port: LiteLLM hashes
   * only `sk-` values, so the key authenticates as nothing and comes back
   * 401. Passing the credential edge's origin here routes the call through
   * the one component that restores the prefix — the same path an SDK
   * takes. Omitted everywhere else, so the chat route keeps its direct hop.
   */
  gatewayBase?: string;
  /**
   * The `messages.id` row this turn wrote, when there is one.
   *
   * Carried so the prompt fingerprint survives the image fallback: the retry
   * sends a DIFFERENT body (pictures stripped), so a body hash would bill a
   * second prompt for one typed message. The row id does not change.
   */
  turnKey?: string | null;
  /** Aborted when the client disconnects, so a closed tab stops billing. */
  signal: AbortSignal;
}

export interface GatewayStreamResult {
  /** The raw SSE body. Never collected into a string on this path. */
  body: ReadableStream<Uint8Array>;
  /** LiteLLM's `x-litellm-call-id` — joins `usage_records.gateway_request_id`. */
  requestId: string | null;
  /**
   * `x-litellm-response-cost`, when the gateway reports it. A header is
   * available before the stream opens, so this survives an abort; the SSE
   * usage block is the fallback and arrives only on a clean finish.
   */
  costUsd: number | null;
  /**
   * Which dialect the BODY of this result speaks.
   *
   * The caller must not re-derive it from the messages it passed in: the
   * image fallback in `streamChatCompletion` retries in Anthropic's dialect
   * with the pictures removed, and in that case no image part remains to
   * infer it from. Parsing those frames as chat completions yields a blank
   * answer with no error — the worst possible failure, because it looks
   * like the model said nothing.
   */
  wire: 'chat' | 'anthropic';
}

export class GatewayError extends Error {
  constructor(
    message: string,
    /** Upstream status, or 0 when the gateway was unreachable. */
    readonly status: number,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

/**
 * The call id, per LiteLLM's documented response headers.
 *
 * `x-litellm-call-id` is the real name; the previous list
 * (`x-litellm-request-id`, `llm_provider-request-id`) matched nothing that
 * LiteLLM sends, so `requestId` was always null and the cost join never
 * resolved. The others stay as cheap fallbacks for a gateway behind a
 * proxy that renames headers.
 */
/**
 * Reasoning headroom on top of the customer's cap.
 *
 * Reasoning tokens are drawn from `max_tokens` BEFORE any answer is
 * written. Measured on this upstream (2026-11-16): a design question with
 * `max_tokens: 2000` spent all 2000 on reasoning, returned
 * `finish_reason: length` and an EMPTY answer — billed in full. At 8000 the
 * same prompt returned 5,754 characters and `finish_reason: stop`.
 *
 * So a small client cap is not a short answer, it is no answer. 4000 is the
 * measured floor that restores one: cap 1000 and cap 2000 both went from
 * truncated to complete.
 *
 * Capped at 65536 — the deployment's max_output_tokens, above which the
 * upstream rejects the request.
 */
const REASONING_HEADROOM = 4000;
function withHeadroom(cap: number | undefined): number | undefined {
  if (cap === undefined) return undefined;
  return Math.min(cap + REASONING_HEADROOM, 65536);
}

/**
 * Per-alias output caps when the caller sets none (2026-12-13 audit).
 *
 * Before this, an unset cap sent NO `max_tokens` on the chat path, so the
 * upstream default (up to the 65,536 deployment ceiling) was the only bound —
 * and at the deployment's pinned `verbosity: high`, `smart`/`fable` chat
 * turns averaged 7–9k output tokens, making decode the majority of total
 * chat latency (p50 totals 17–43s). A cap is not a quality cut when the
 * preset dial can raise it; it is the difference between "answers until it
 * stops" and "answers, then stops". `frontier`/`fable` keep a generous 8192:
 * a user on those tiers is usually asking for length.
 */
const DEFAULT_OUTPUT_CAPS: Record<string, number> = {
  // A single self-contained HTML page is 2–8k output tokens on its own. A
  // 2048 cap (measured 2026-12-22 on a landing-page request) cut the document
  // mid-tag and reported `finish_reason: length`. 8192 is the floor that lets
  // a complete page land on every tier; shorter answers still stop when the
  // model stops.
  fast: 8192,
  'claude-fast': 8192,
  smart: 8192,
  'claude-smart': 8192,
  frontier: 8192,
  'claude-frontier': 8192,
  fable: 8192,
  'claude-fable': 8192,
};

/** The cap `alias` gets when the caller sets none; undefined for unknown aliases. */
export function defaultOutputCap(alias: string): number | undefined {
  return DEFAULT_OUTPUT_CAPS[alias];
}


const CALL_ID_HEADERS = ['x-litellm-call-id', 'x-request-id'];

/** Documented cost headers. Absent when the deployment does not price calls. */
const COST_HEADERS = ['x-litellm-response-cost'];

/**
 * Does this turn need the Anthropic wire format?
 *
 * Only images force it, and only because the alternative is silent: the
 * same picture sent to `/v1/chat/completions` returns 200 and the model
 * answers "Blue" about a solid red square. There is no error to catch — the
 * pixels simply are not forwarded — so the choice has to be made before the
 * request rather than after a failure.
 */
export function needsAnthropicWire(messages: WireMessage[]): boolean {
  return messages.some(
    (m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image'),
  );
}

/** The text shown in place of a picture that had to be dropped. */
const DROPPED_IMAGE_NOTE =
  '[An image in this conversation could not be sent and is not visible to you.]';

/**
 * The same messages with every image replaced by a note.
 *
 * The LAST line of defence, used only when a request carrying images came
 * back 400. A rejected image is a deterministic failure: the same body
 * fails the same way forever, so retrying it unchanged (which is exactly
 * what LiteLLM's `num_retries: 6` did) burns six attempts and then hands the
 * customer "try again in a moment" — advice that can never work. Answering
 * without the picture is a degraded answer; failing is no answer at all.
 *
 * The note is not decoration: a model shown a question about a picture and
 * no picture will happily invent one, and "I cannot see it" is the only
 * honest reply available.
 */
export function withoutImages(messages: WireMessage[]): WireMessage[] {
  return messages.map((m) => {
    if (!Array.isArray(m.content)) return m;
    const hadImage = m.content.some((p) => p.type === 'image');
    if (!hadImage) return m;
    const text = m.content
      .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
      .map((p) => p.text)
      .join('\n\n');
    return { role: m.role, content: `${text}\n\n${DROPPED_IMAGE_NOTE}`.trim() };
  });
}

/**
 * Anthropic's `/v1/messages` body from our messages.
 *
 * The differences from chat completions are all mechanical: the system
 * prompt is a top-level `system` field rather than a message, there is no
 * `stream_options` (usage is on every stream by default), and `max_tokens`
 * is REQUIRED rather than optional — so a missing value gets a generous
 * default instead of the upstream's 400.
 */
function anthropicBody(input: GatewayStreamRequest): Record<string, unknown> {
  const system = input.messages
    .filter((m) => m.role === 'system')
    .map((m) => (typeof m.content === 'string' ? m.content : partsToText(m.content)))
    .filter((s) => s.length > 0)
    .join('\n\n');

  const messages = input.messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role,
      content:
        typeof m.content === 'string'
          ? [{ type: 'text', text: m.content }]
          : m.content,
    }));

  return {
    model: input.alias,
    messages,
    ...(system.length > 0 ? { system } : {}),
    max_tokens: withHeadroom(input.maxOutputTokens ?? defaultOutputCap(input.alias)) ?? 8192,
    stream: true,
    ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
  };
}

/** A parts array flattened back to text, for the rare role that needs it. */
function partsToText(parts: ContentPart[]): string {
  return parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('\n\n');
}

export async function streamChatCompletion(
  input: GatewayStreamRequest,
): Promise<GatewayStreamResult> {
  if (needsAnthropicWire(input.messages)) {
    try {
      return await streamAnthropic(input);
    } catch (e) {
      // A 400 or a 413 on the image path is the upstream refusing a
      // PICTURE, not the user's words — a media type it will not read, an
      // encoding it cannot decode, a body too large because every past
      // image is re-sent. It is deterministic, so the six retries LiteLLM
      // already spent changed nothing and a seventh would not either.
      // Answer the conversation without the pixels instead of handing back
      // an error the customer can only retry into the same wall. Any other
      // status propagates untouched.
      if (!(e instanceof GatewayError) || (e.status !== 400 && e.status !== 413)) throw e;
      if (input.signal.aborted) throw e;
      // Retried in the CHAT dialect, not Anthropic's: with the pictures
      // gone there is nothing left that only Anthropic's wire can carry, and
      // chat completions is the dialect every caller's SSE parser already
      // reads. Re-sending in Anthropic's dialect would stream frames the
      // playground cannot parse — a blank answer with no error.
      return postChat({ ...input, messages: withoutImages(input.messages) });
    }
  }
  return postChat(input);
}

async function postChat(input: GatewayStreamRequest): Promise<GatewayStreamResult> {
  let res: Response;
  try {
    res = await fetch(`${input.gatewayBase ?? AGW_BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.gatewayKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        // The portal bypasses the edge, so it sets the same header the edge
        // would. Identity is the typed message's row id, NOT a hash of this
        // body: the image fallback re-enters here with pictures stripped, and
        // a different body must still be the same prompt.
        [USER_MESSAGES_HEADER]: userMessagesHeader(
          { model: input.alias, messages: input.messages },
          input.turnKey,
        ),
        // Plain headers the access-log CEL prefers (config/agentgateway):
        // the turn's row id is the collector's chat-backfill join key.
        'x-zaino-prompt-id': promptIdentity(
          { model: input.alias, messages: input.messages },
          input.turnKey,
        ),
        'x-zaino-user-messages': '1',
      },
      body: JSON.stringify({
        model: input.alias,
        messages: input.messages,
        stream: true,
        // Without this, LiteLLM may omit the final usage block, and the
        // difference between "cost is knowable" and "cost is estimated"
        // is exactly that block.
        stream_options: { include_usage: true },
        ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
        // Always bounded: an explicit caller cap wins, otherwise the
        // per-alias default above applies. Sending no cap at all lets the
        // upstream's 65k ceiling be the only limit on answer length.
        ...(withHeadroom(input.maxOutputTokens ?? defaultOutputCap(input.alias)) !== undefined
          ? { max_tokens: withHeadroom(input.maxOutputTokens ?? defaultOutputCap(input.alias)) }
          : {}),
        ...(input.reasoningEffort !== undefined
          ? { reasoning_effort: input.reasoningEffort }
          : {}),
      }),
      signal: input.signal,
      // No `cache` knob: this is a POST, and Next's fetch patch is not in
      // play for a server-side call outside a route's own caching layer.
    });
  } catch (e) {
    if (input.signal.aborted) throw e;
    // "fetch failed" alone is undiagnosable; the cause distinguishes
    // ECONNREFUSED (gateway down) from EAI_AGAIN (DNS) from a reset.
    const cause =
      e instanceof Error && e.cause
        ? ` (${(e.cause as { code?: string }).code ?? String(e.cause)})`
        : '';
    throw new GatewayError(
      `The gateway is unreachable${cause}. Try again in a moment.`,
      0,
    );
  }

  if (!res.ok) {
    // Read the body only on the ERROR path — it is small, and the message
    // LiteLLM returns ("model not allowed", "budget exceeded") is the one
    // the user needs. Success bodies are never collected.
    const detail = await safeErrorDetail(res);
    throw new GatewayError(detail ?? sentenceForStatus(res.status), res.status);
  }

  if (!res.body) {
    throw new GatewayError('The gateway returned no stream. Try again in a moment.', res.status);
  }

  return {
    body: res.body,
    requestId: headerFrom(res, CALL_ID_HEADERS),
    costUsd: costFrom(res),
    wire: 'chat',
  };
}

/**
 * The same call, spoken in Anthropic's dialect.
 *
 * Split from the chat path rather than folded into it because the two
 * differ in shape, not just in a header: a different endpoint, a different
 * body, `anthropic-version` required, and a different SSE vocabulary
 * downstream. An `if` in the middle of one function would leave the reader
 * tracking two protocols at once.
 *
 * Errors are translated back to the same `GatewayError`, so the route's
 * existing handling — including the key-rotation retry on a 401 — works
 * unchanged on this path.
 */
async function streamAnthropic(
  input: GatewayStreamRequest,
): Promise<GatewayStreamResult> {
  let res: Response;
  try {
    res = await fetch(`${input.gatewayBase ?? AGW_BASE}/v1/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.gatewayKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        // Required by the wire format; the gateway defaults it, but an
        // explicit value is what keeps a future gateway default from
        // silently changing the response shape under us.
        'anthropic-version': '2023-06-01',
        'x-zaino-prompt-id': promptIdentity(
          { model: input.alias, messages: input.messages },
          input.turnKey,
        ),
        'x-zaino-user-messages': '1',
      },
      body: JSON.stringify(anthropicBody(input)),
      signal: input.signal,
    });
  } catch (e) {
    if (input.signal.aborted) throw e;
    const cause =
      e instanceof Error && e.cause
        ? ` (${(e.cause as { code?: string }).code ?? String(e.cause)})`
        : '';
    throw new GatewayError(
      `The gateway is unreachable${cause}. Try again in a moment.`,
      0,
    );
  }

  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    throw new GatewayError(detail ?? sentenceForStatus(res.status), res.status);
  }
  if (!res.body) {
    throw new GatewayError('The gateway returned no stream. Try again in a moment.', res.status);
  }

  return {
    body: res.body,
    requestId: headerFrom(res, CALL_ID_HEADERS),
    costUsd: costFrom(res),
    wire: 'anthropic',
  };
}

function headerFrom(res: Response, names: string[]): string | null {
  for (const name of names) {
    const value = res.headers.get(name);
    if (value) return value;
  }
  return null;
}

function costFrom(res: Response): number | null {
  const raw = headerFrom(res, COST_HEADERS);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * A message a customer can act on.
 *
 * Deliberately NOT the upstream body verbatim: it can name the model behind
 * an alias, and an alias that leaks its upstream is a promise we can no
 * longer keep (lib/pricing/alias.ts). The status is the reliable signal;
 * the body is only used when it is already customer-safe.
 */
async function safeErrorDetail(res: Response): Promise<string | null> {
  let text: string;
  try {
    text = await res.text();
  } catch {
    return null;
  }

  // Server-side only: the upstream error TYPE and CODE, never its message
  // (which can echo prompt content). The client still gets the sanitized
  // sentences below — this log line is what turns an 8% silent-failure rate
  // into a diagnosable list instead of "try again in a moment" (audit P1-7).
  type UpstreamErrorBody = {
    error?: { message?: string; code?: unknown; type?: unknown } | string;
    message?: string;
    code?: unknown;
    type?: unknown;
  };
  let parsed: UpstreamErrorBody | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as UpstreamErrorBody;
    } catch {
      parsed = null;
    }
  }
  const errObj =
    parsed && typeof parsed.error === 'object' && parsed.error !== null ? parsed.error : null;
  log.warn('gateway: upstream rejected the request', {
    status: res.status,
    upstreamCode: String(errObj?.code ?? parsed?.code ?? ''),
    upstreamType: String(errObj?.type ?? parsed?.type ?? ''),
  });

  if (res.status === 429) return 'Too many requests. Wait a moment and try again.';
  // 401/403 from the gateway means OUR key is wrong or narrowed — a deploy
  // problem, not something the user caused. Say so generically.
  if (res.status === 401 || res.status === 403) return sentenceForStatus(res.status);
  if (!parsed) return null;

  const raw =
    typeof parsed.error === 'string'
      ? parsed.error
      : (parsed.error?.message ?? parsed.message ?? '');
  const cleaned = stripUpstreamNames(raw);
  return cleaned.length > 0 && cleaned.length < 300 ? cleaned : null;
}

function sentenceForStatus(status: number): string {
  if (status === 401 || status === 403) {
    return 'The gateway refused this request. If it keeps happening, contact support.';
  }
  if (status === 400) return 'That message could not be sent. Try rephrasing it.';
  if (status === 404) return 'That model is not available right now.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status >= 500) return 'The gateway could not complete the request. Try again in a moment.';
  return 'The gateway refused the request.';
}

/**
 * Remove anything that looks like an upstream model identifier.
 *
 * The alias map lives in `prices/models.yaml` and is loaded per-request
 * elsewhere; pulling it in here would put file I/O on the failure path of
 * a stream. This is the cheap version: an upstream id always contains a
 * `/` (provider-qualified) or a version-ish suffix, and both read as noise
 * to a customer anyway.
 */
function stripUpstreamNames(text: string): string {
  return text
    .replace(/\b[a-z0-9_.-]+\/[a-z0-9_.:-]+/gi, 'the model')
    .replace(/\b(model|deployment)\s+['"]?[a-z0-9_.:-]{8,}['"]?/gi, 'the model')
    .trim();
}

export interface GatewayCompletion {
  content: string;
  requestId: string | null;
  costUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

/**
 * One non-streaming completion, for callers that need the WHOLE answer
 * before doing anything with it.
 *
 * Separate from `streamChatCompletion` rather than a flag on it: the
 * streaming path is deliberately never collected into a string (a
 * four-minute answer is not something to hold in memory twice), and the
 * callers here — memory extraction, a scheduled prompt — want a short
 * structured reply, not a transcript. Sharing one function would mean the
 * hot path carries the cold path's buffering.
 *
 * Still metered: same endpoint, same gateway, same key. A background
 * extraction that bypassed LiteLLM would be an unmetered model path, which
 * the platform invariant forbids outright.
 *
 * `timeoutMs` is a hard AbortSignal — this is called from a job and a
 * fire-and-forget task, where a hung upstream must not pin a worker.
 */
export async function completeOnce(input: {
  alias: string;
  gatewayKey: string;
  messages: { role: 'user' | 'assistant' | 'system'; content: string }[];
  temperature?: number;
  maxOutputTokens?: number;
  reasoningEffort?: string;
  timeoutMs?: number;
  /** Human messages this call carries: 0 for the portal's own background work. */
  userMessages?: 0 | 1;
  /** The typed turn's row id, so each turn is its own prompt. */
  turnKey?: string;
}): Promise<GatewayCompletion> {
  let res: Response;
  try {
    res = await fetch(`${AGW_BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.gatewayKey}`,
        'Content-Type': 'application/json',
        accept: 'application/json',
        'x-zaino-user-messages': String(input.userMessages ?? 1),
        ...(input.turnKey ? { 'x-zaino-prompt-id': input.turnKey } : {}),
      },
      body: JSON.stringify({
        model: input.alias,
        messages: input.messages,
        stream: false,
        ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
        ...(input.maxOutputTokens !== undefined ? { max_tokens: withHeadroom(input.maxOutputTokens) } : {}),
        ...(input.reasoningEffort ? { reasoning_effort: input.reasoningEffort } : {}),
      }),
      signal: AbortSignal.timeout(input.timeoutMs ?? 60_000),
    });
  } catch (e) {
    const cause =
      e instanceof Error && e.cause
        ? ` (${(e.cause as { code?: string }).code ?? String(e.cause)})`
        : '';
    throw new GatewayError(`The gateway is unreachable${cause}.`, 0);
  }

  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    throw new GatewayError(detail ?? sentenceForStatus(res.status), res.status);
  }

  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: {
      prompt_tokens?: number | null;
      completion_tokens?: number | null;
      prompt_tokens_details?: { cached_tokens?: number | null } | null;
      response_cost?: number | null;
      cost?: number | null;
    } | null;
  } | null;

  const content = body?.choices?.[0]?.message?.content ?? '';
  const prompt = body?.usage?.prompt_tokens ?? null;
  const cached = body?.usage?.prompt_tokens_details?.cached_tokens ?? 0;
  const cost = body?.usage?.response_cost ?? body?.usage?.cost ?? null;

  return {
    content,
    requestId: headerFrom(res, CALL_ID_HEADERS),
    costUsd: typeof cost === 'number' && Number.isFinite(cost) ? cost : null,
    inputTokens: prompt === null ? null : Math.max(prompt - (cached ?? 0), 0),
    outputTokens: body?.usage?.completion_tokens ?? null,
  };
}
