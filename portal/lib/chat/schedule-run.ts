/**
 * Executing a due scheduled prompt (audit #15).
 *
 * DESIGN CONSTRAINT THAT SHAPES EVERYTHING: a scheduled run is a real,
 * metered model call with nobody watching. So it must be
 *   * metered — it goes through the same gateway on the same org key, so it
 *     lands in `usage_records` like a typed turn;
 *   * bounded — one call, capped output, hard timeout, no follow-ups;
 *   * honest — the result is appended to a conversation as a normal
 *     assistant message, so the user can see what it said and what it cost;
 *   * claimable — `FOR UPDATE SKIP LOCKED` so two job workers cannot run
 *     the same schedule twice.
 *
 * It reuses `completeOnce`, not the streaming path: there is no reader to
 * stream to, and collecting a bounded answer is exactly what that function
 * is for.
 */
import { sql } from 'drizzle-orm';

import { db } from '@/db';
import { completeOnce } from '@/lib/chat/gateway';
import { getChatCredential } from '@/lib/chat/key';
import { wallReason } from '@/lib/chat/wall';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import { reserveFreeChatTurn, refundFreeChatTurn } from '@/lib/chat/daily-quota';
import { appendMessage, finishMessage } from '@/lib/chat/service';
import { log } from '@/lib/log';

/** How many schedules one job pass will run. A bound, not a target. */
const BATCH = 5;
/** Output cap for a scheduled answer. Longer than this is a report, and a
 *  report belongs in a chat where someone is watching the cost. */
const MAX_OUTPUT_TOKENS = 1500;

export interface ScheduleRunResult {
  id: string;
  ok: boolean;
  error?: string;
}

/**
 * Claim and run due schedules.
 *
 * The claim is a single UPDATE … RETURNING inside a CTE so the row is marked
 * `last_run_at = now()` and `next_run_at` advanced in the same statement
 * that selects it. If the process dies after the claim, the schedule waits
 * one interval rather than instantly re-running — a duplicate model call is
 * worse than a late one.
 */
export async function runDueSchedules(): Promise<ScheduleRunResult[]> {
  let claimed: {
    id: string;
    organization_id: string;
    user_id: string;
    conversation_id: string | null;
    prompt: string;
    alias: string;
    every_minutes: number;
  }[];

  try {
    claimed = (await db.execute(sql`
      WITH due AS (
        SELECT id FROM scheduled_prompts
         WHERE enabled
           AND next_run_at <= now()
         ORDER BY next_run_at
         FOR UPDATE SKIP LOCKED
         LIMIT ${BATCH}
      )
      UPDATE scheduled_prompts p
         SET last_run_at = now(),
             next_run_at = now() + (p.every_minutes || ' minutes')::interval
        FROM due
       WHERE p.id = due.id
      RETURNING p.id, p.organization_id, p.user_id, p.conversation_id,
                p.prompt, p.alias, p.every_minutes
    `)) as unknown as typeof claimed;
  } catch (e) {
    log.error('schedule claim failed', { error: e instanceof Error ? e.message : String(e) });
    return [];
  }

  const results: ScheduleRunResult[] = [];
  for (const job of claimed) {
    try {
      await runOne(job);
      results.push({ id: job.id, ok: true });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'unknown';
      log.warn('scheduled prompt failed', { id: job.id, error: message });
      await db
        .execute(sql`
          UPDATE scheduled_prompts
             SET last_status = 'error', last_error = ${message.slice(0, 500)}
           WHERE id = ${job.id}::uuid
        `)
        .catch(() => {});
      results.push({ id: job.id, ok: false, error: message });
    }
  }
  return results;
}

async function runOne(job: {
  id: string;
  organization_id: string;
  user_id: string;
  conversation_id: string | null;
  prompt: string;
  alias: string;
}): Promise<void> {
  // The wall, again. CRUD checked it, but a plan can lapse between then and
  // the run, and an automatic turn must not be the one exemption: check
  // first so a refused run does not leave a conversation behind.
  const wall = await getAllowedModels(job.organization_id, job.user_id);
  const refused = wallReason(wall, job.alias);
  if (refused) {
    throw new Error(refused.message);
  }

  // A scheduled turn spends the free tier's daily allowance exactly like a
  // typed one, or a free user could run unlimited messages past the cap by
  // scheduling them. Reserve before the model call; refund if it fails.
  let reservedFreeTurn = false;
  if (wall.kind === 'free' && wall.dailyChat && wall.dailyChat.limit > 0) {
    const daily = await reserveFreeChatTurn(job.user_id, wall.dailyChat.limit);
    if (!daily.allowed) {
      throw new Error(
        `The daily free-message allowance (${daily.limit}) is spent; the schedule waits until midnight Tunis time.`,
      );
    }
    reservedFreeTurn = true;
  }

  // A schedule with no conversation gets one created for it, so the answer
  // has somewhere to live. The title names the schedule rather than the
  // prompt, so a user scanning the sidebar can tell automated chats apart.
  let conversationId = job.conversation_id;
  if (!conversationId) {
    const rows = (await db.execute(sql`
      INSERT INTO conversations (organization_id, user_id, title, model)
      VALUES (${job.organization_id}::uuid, ${job.user_id}::uuid,
              ${`Scheduled: ${job.prompt.slice(0, 40)}`}, ${job.alias})
      RETURNING id
    `)) as unknown as { id: string }[];
    conversationId = rows[0]?.id ?? null;
    if (!conversationId) throw new Error('could not create a conversation');

    await db.execute(sql`
      UPDATE scheduled_prompts
         SET conversation_id = ${conversationId}::uuid
       WHERE id = ${job.id}::uuid
    `);
  }

  const credential = await getChatCredential({
    organizationId: job.organization_id,
    userId: job.user_id,
    models: [job.alias],
  });

  const userMessageId = await appendMessage({
    conversationId,
    role: 'user',
    content: job.prompt,
  });

  const assistantId = await appendMessage({
    conversationId,
    role: 'assistant',
    content: '',
    model: job.alias,
    status: 'pending',
  });

  const started = Date.now();
  try {
    const result = await completeOnce({
      alias: job.alias,
      gatewayKey: credential.gatewayKey,
      // The PROMPT identity is the user message's row id, matching the web
      // chat (`turnKey: userMessageId`). Passing the assistant id made the
      // ledger row a second key for the same turn and broke the message-id
      // backfill join, which keys on the user row.
      turnKey: userMessageId,
      messages: [{ role: 'user', content: job.prompt }],
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      timeoutMs: 180_000,
    });

    await finishMessage({
      messageId: assistantId,
      content: result.content,
      status: 'complete',
      latencyMs: Date.now() - started,
      gatewayRequestId: result.requestId,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      costUsd: result.costUsd,
      // Telemetry, not money: this turn had no human in it.
      meta: { scheduled: true, scheduleId: job.id, userMessageId },
    });

    await db.execute(sql`
      UPDATE scheduled_prompts
         SET last_status = 'ok', last_error = NULL
       WHERE id = ${job.id}::uuid
    `);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'The scheduled run failed.';
    // A run that produced no answer must not cost a free user a message.
    if (reservedFreeTurn) await refundFreeChatTurn(job.user_id);
    // The assistant row exists and stays, marked as an error: a scheduled
    // prompt that silently vanishes is worse than one that says it failed.
    await finishMessage({
      messageId: assistantId,
      content: '',
      status: 'error',
      error: message,
      latencyMs: Date.now() - started,
      meta: { scheduled: true, scheduleId: job.id },
    });
    throw e;
  }
}

/** The codes a "run now" route can map onto an HTTP status. */
export type RunNowCode = 'payment_required' | 'forbidden' | 'not_found' | 'upstream';

export interface RunNowResult {
  ok: boolean;
  error?: string;
  code?: RunNowCode;
}

/**
 * Run one schedule on demand, scoped to the caller's org AND user.
 *
 * WHY A WRAPPER, NOT `runDueSchedules`. The cron path claims rows by
 * `next_run_at` and advances the interval clock; a manual run must do
 * neither. It also needs a CUSTOMER-SHAPED answer: `runOne` throws an
 * uncoded Error, which a route would turn into a generic 502. So this
 * resolves the row (org + user, so another tenant's id is invisible),
 * checks the same wall a manual turn hits and returns its exact code, then
 * delegates to `runOne` — the one place a scheduled turn is executed, so
 * the manual path cannot diverge from the automatic one.
 *
 * `last_run_at` is set here for the row's "last run" reading; `next_run_at`
 * is deliberately left alone so a run-now does not push the next automatic
 * run back.
 */
export async function runScheduleNow(input: {
  organizationId: string;
  userId: string;
  id: string;
}): Promise<RunNowResult> {
  const rows = (await db.execute(sql`
    SELECT id, organization_id, user_id, conversation_id, prompt, alias
      FROM scheduled_prompts
     WHERE id              = ${input.id}::uuid
       AND organization_id = ${input.organizationId}::uuid
       AND user_id         = ${input.userId}::uuid
  `)) as unknown as {
    id: string;
    organization_id: string;
    user_id: string;
    conversation_id: string | null;
    prompt: string;
    alias: string;
  }[];

  const job = rows[0];
  if (!job) return { ok: false, code: 'not_found', error: 'That schedule does not exist.' };

  // Same wall the manual turn and the cron run hit. Checked BEFORE the call
  // so a refused run returns 402/403 — the customer's own sentence — rather
  // than a 502 from `runOne` throwing after the fact.
  const refused = wallReason(await getAllowedModels(input.organizationId, input.userId), job.alias);
  if (refused) {
    return {
      ok: false,
      code: refused.code as RunNowCode,
      error: refused.message,
    };
  }

  try {
    await runOne(job);
    await db.execute(sql`
      UPDATE scheduled_prompts SET last_run_at = now() WHERE id = ${job.id}::uuid
    `);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      code: 'upstream',
      error: e instanceof Error ? e.message : 'The scheduled run failed.',
    };
  }
}
