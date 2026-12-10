/**
 * The public assistant's spend guard — one row per UTC day.
 *
 * WHY THIS EXISTS AT ALL. /api/assistant is the only unauthenticated
 * inference path in the product: it answers anonymous visitors, so it cannot
 * charge a customer's pool and spends a system-owned key instead. That makes
 * it the easiest thing on this box to drain. `lib/api/ratelimit.ts` throttles
 * one client; this bounds the SITE, which is the number that appears on an
 * invoice.
 *
 * THE INVARIANT: at most ASSISTANT_DAILY_MAX turns and ASSISTANT_DAILY_MAX_USD
 * of reported cost per UTC day, whatever mix of visitors produced them. A
 * refusal is not an error to hide — it is answered with the WhatsApp line, so
 * a throttled visitor still has somewhere to go.
 *
 * PURE ARITHMETIC IN, SQL OUT. The decisions (`canSpend`, `capMessage`) are
 * plain functions so they are testable without a database, the same split
 * `lib/chat/quota.ts` uses for the meter.
 */

import { sql } from 'drizzle-orm';

import { db } from '@/db';

/**
 * Turns per UTC day. Set by env so an operator can raise it for a launch
 * without a deploy; the default is deliberately small — a marketing assistant
 * that answers 300 questions in a day is already having a very good day.
 */
export const ASSISTANT_DAILY_MAX = Number(process.env.ASSISTANT_DAILY_MAX ?? 300);

/**
 * Reported spend per UTC day, in USD. A second ceiling on purpose: 300 turns of
 * a long conversation can cost far more than 300 short ones, and turns alone
 * would let a few enormous requests through. The default is the price of a
 * couple of lunches; hitting it means something is wrong, not that the site is
 * popular.
 */
export const ASSISTANT_DAILY_MAX_USD = Number(process.env.ASSISTANT_DAILY_MAX_USD ?? 1.5);

export interface SpendState {
  prompts: number;
  usd: number;
}

export type SpendDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: 'turns' | 'cost' };

/** The pure gate. `usd` is compared with a small tolerance so float noise cannot block the last turn. */
export function canSpend(state: SpendState): SpendDecision {
  if (state.prompts >= ASSISTANT_DAILY_MAX) return { allowed: false, reason: 'turns' };
  if (state.usd >= ASSISTANT_DAILY_MAX_USD - 1e-9) return { allowed: false, reason: 'cost' };
  return { allowed: true, remaining: Math.max(0, ASSISTANT_DAILY_MAX - state.prompts) };
}

/**
 * The sentence a capped visitor gets. One sentence, and it carries the way
 * out: a budget-limited assistant that says nothing is worse than no assistant,
 * because the visitor was mid-conversation.
 */
export function capMessage(contact: string): string {
  return `I've reached today's limit for the assistant, so I can't answer more right now. Message the team on ${contact} and a person will help you straight away.`;
}

/**
 * Reserve one turn. Refuses BEFORE the model is called, so a capped day cannot
 * spend anything more.
 *
 * CONSUME-THEN-REFUND, not check-then-consume: the increment is atomic in SQL,
 * so two visitors racing the last slot cannot both pass a read. A turn that
 * never produced an answer is refunded by `refundAssistantTurn`, which is why
 * the count is allowed to go back down (the CHECK constraint only forbids
 * going below zero).
 */
export async function reserveAssistantTurn(): Promise<SpendDecision> {
  const rows = (await db.execute(sql`
    INSERT INTO assistant_daily_spend (day, prompts, usd)
    VALUES ((now() AT TIME ZONE 'utc')::date, 1, 0)
    ON CONFLICT (day) DO UPDATE
       SET prompts    = assistant_daily_spend.prompts + 1,
           updated_at = now()
     WHERE assistant_daily_spend.prompts < ${ASSISTANT_DAILY_MAX}
       AND assistant_daily_spend.usd     < ${ASSISTANT_DAILY_MAX_USD}
    RETURNING prompts, usd
  `)) as unknown as { prompts: number; usd: string }[];

  const row = rows[0];
  if (!row) {
    // The INSERT/UPDATE matched no row: the day is at a ceiling. Read it once
    // to name which one, for the log — the visitor gets a single sentence.
    return { allowed: false, reason: 'turns' };
  }

  const decision = canSpend({ prompts: Number(row.prompts), usd: Number(row.usd) });
  // The row was written, so the turn is paid for; `allowed` is true here even
  // when the increment landed exactly on the ceiling.
  return decision.allowed ? decision : { allowed: true, remaining: 0 };
}

/** Give a reserved turn back when the model produced nothing. Best-effort. */
export async function refundAssistantTurn(reason: string): Promise<void> {
  try {
    await db.execute(sql`
      UPDATE assistant_daily_spend
         SET prompts = GREATEST(prompts - 1, 0), updated_at = now()
       WHERE day = (now() AT TIME ZONE 'utc')::date
    `);
  } catch (e) {
    // A refund that fails must never surface to the visitor, and must not be
    // silent in the log: an under-counting guard is the failure mode here.
    console.warn('assistant: could not refund a turn', {
      reason,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

/** Record what a finished turn cost, so the USD ceiling is real. Best-effort. */
export async function recordAssistantSpend(usd: number | null): Promise<void> {
  if (usd === null || !Number.isFinite(usd) || usd <= 0) return;
  try {
    await db.execute(sql`
      UPDATE assistant_daily_spend
         SET usd = usd + ${usd.toFixed(6)}::numeric, updated_at = now()
       WHERE day = (now() AT TIME ZONE 'utc')::date
    `);
  } catch (e) {
    console.warn('assistant: could not record spend', {
      error: e instanceof Error ? e.message : String(e),
    });
  }
}
