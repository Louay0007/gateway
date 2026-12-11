/**
 * The free tier's daily chat meter — one row per (user, Tunis day).
 *
 * WHY A COUNTER AND NOT A SCAN. The paid meter is `COUNT(DISTINCT prompt_id)`
 * over a month (0059/0061). A DAILY per-user allowance cannot be a scan,
 * because two sends racing the last slot must not both pass it. This table is
 * written with one atomic UPSERT, exactly the shape `lib/assistant/limit.ts`
 * already proves for the anonymous assistant — same consume-then-refund
 * discipline, a different key (the signed-in user, not the site).
 *
 * THE INVARIANT: at most `limit` free chat messages per user per Tunis day.
 * A message that produced no answer is refunded, so a gateway outage does not
 * eat a user's allowance.
 *
 * PURE ARITHMETIC IN, SQL OUT, like the rest of the quota code: the decision
 * (`canChatDaily`) is testable without a database.
 */

import { sql } from 'drizzle-orm';

import { db } from '@/db';
import { CHAT_DAILY_FREE } from '@/lib/pricing/facts';

/**
 * The published free-tier cap. `plans.chat_daily_limit` is authoritative at
 * runtime; this is the number the pricing page prints, and a test pins the
 * two together so a copy edit cannot promise a number the wall does not
 * enforce.
 */
export const FREE_CHAT_DAILY = CHAT_DAILY_FREE;

export interface DailyChatState {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}

/**
 * The pure gate. `limit <= 0` means "no daily cap" (a paid/trial row) —
 * allowed, unbounded. `remaining` is clamped at zero so the 31st attempt
 * reports 0, not -1.
 */
export function canChatDaily(used: number, limit: number): DailyChatState {
  if (!Number.isFinite(limit) || limit <= 0) {
    return { allowed: true, used: Math.max(0, used), limit: 0, remaining: Infinity };
  }
  const u = Number.isFinite(used) ? Math.max(0, used) : 0;
  return {
    allowed: u < limit,
    used: u,
    limit,
    remaining: Math.max(0, limit - u),
  };
}

/**
 * The Tunis calendar day, as a SQL fragment yielding a `date`.
 *
 * Tunis is UTC+1 year-round (no DST), so shifting the clock +60 minutes and
 * taking the date is exact — the same reasoning `lib/entitlements/quota.ts`
 * uses for the token windows. `now() AT TIME ZONE 'utc'` gives a naive UTC
 * timestamp; adding an hour moves it to Tunis wall-clock; `::date` is then
 * the Tunis day. A plain UTC date would reset the allowance at 01:00 Tunis,
 * which is not the "midnight" the pricing page promises.
 */
export function tunisDayExpr(): string {
  return `((now() AT TIME ZONE 'utc') + interval '60 minutes')::date`;
}

/**
 * Seconds until the next Tunis midnight, for a `Retry-After` header.
 *
 * Tunis is a fixed UTC+1, so the next midnight is simply the next whole
 * hour boundary offset by an hour. Pure arithmetic, no locale parsing.
 */
export function secondsUntilTunisMidnight(now: Date = new Date()): number {
  const nowMs = now.getTime() + 60 * 60_000; // shift to Tunis wall clock
  const dayMs = 24 * 60 * 60_000;
  const nextMidnight = Math.ceil(nowMs / dayMs) * dayMs;
  return Math.max(1, Math.ceil((nextMidnight - nowMs) / 1000));
}

/** The Tunis day as a parameterised fragment, so callers bind, not interpolate. */
const TUNIS_DAY = sql.raw("((now() AT TIME ZONE 'utc') + interval '60 minutes')::date");

/**
 * Reserve one message. Refuses BEFORE the model is called.
 *
 * The WHERE clause on the conflict branch is what makes this atomic: only a
 * row whose `messages < limit` is incremented, and a refused day returns NO
 * row. Two concurrent senders serialize on the row lock, so the (limit+1)-th
 * cannot slip through. Consume-then-refund, never check-then-consume.
 *
 * A missing return (no row) means the day is at its ceiling.
 */
export async function reserveFreeChatTurn(
  userId: string,
  limit: number,
): Promise<DailyChatState> {
  // A non-positive limit is a caller bug or a paid row; never wall on it.
  if (!Number.isFinite(limit) || limit <= 0) {
    return { allowed: true, used: 0, limit: 0, remaining: Infinity };
  }

  const rows = (await db.execute(sql`
    INSERT INTO chat_daily_usage (user_id, day, messages)
    VALUES (${userId}::uuid, ${TUNIS_DAY}, 1)
    ON CONFLICT (user_id, day) DO UPDATE
       SET messages   = chat_daily_usage.messages + 1,
           updated_at = now()
     WHERE chat_daily_usage.messages < ${Math.floor(limit)}
    RETURNING messages
  `)) as unknown as { messages: number }[];

  const row = rows[0];
  if (!row) {
    // The upsert matched no row: the day is spent. Read the count once for
    // the caller's copy — best-effort; a racing read here only affects the
    // wording of a refusal, never the decision.
    const state = await readFreeChatUsage(userId, limit);
    return { allowed: false, used: state.used, limit, remaining: 0 };
  }

  const used = Number(row.messages);
  return { allowed: true, used, limit, remaining: Math.max(0, limit - used) };
}

/**
 * Give a reserved message back when no answer was produced — a gateway 5xx,
 * a validation failure after reservation, an abort before the first token.
 *
 * Best-effort and silent to the user, like `refundAssistantTurn`: a failed
 * refund under-counts usage, which is the safe direction (the alternative
 * steals a message from a user who got nothing).
 */
export async function refundFreeChatTurn(userId: string): Promise<void> {
  try {
    await db.execute(sql`
      UPDATE chat_daily_usage
         SET messages = GREATEST(messages - 1, 0), updated_at = now()
       WHERE user_id = ${userId}::uuid
         AND day = ${TUNIS_DAY}
    `);
  } catch (e) {
    console.warn('chat daily quota: could not refund a turn', {
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

/**
 * Today's usage without incrementing — for the composer's meter.
 *
 * Returns a full allowance when the table has no row yet (a user who has not
 * sent anything today is at 0 of `limit`).
 */
export async function readFreeChatUsage(
  userId: string,
  limit: number,
): Promise<{ used: number; limit: number; remaining: number }> {
  if (!Number.isFinite(limit) || limit <= 0) {
    return { used: 0, limit: 0, remaining: Infinity };
  }
  try {
    const rows = (await db.execute(sql`
      SELECT messages FROM chat_daily_usage
       WHERE user_id = ${userId}::uuid
         AND day = ${TUNIS_DAY}
       LIMIT 1
    `)) as unknown as { messages: number }[];
    const used = Number(rows[0]?.messages ?? 0);
    return { used, limit, remaining: Math.max(0, limit - used) };
  } catch (e) {
    // A meter read must never block the screen. Treat an error as "fresh"
    // rather than "spent": the reserve path is the real gate.
    console.warn('chat daily quota: could not read usage', {
      error: e instanceof Error ? e.message : String(e),
    });
    return { used: 0, limit, remaining: limit };
  }
}
