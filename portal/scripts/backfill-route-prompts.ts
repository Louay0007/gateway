/**
 * Backfill `usage_records.route` and `prompt_count` from the gateway log DB.
 *
 * WHY A SCRIPT AND NOT A MIGRATION. The routes that identify each row's wire
 * path (`zaino_route`, `http.path`) and the client's human-message count
 * (`zaino_user_messages`) live in the agentgateway log database, a different
 * DB on the same host. A SQL migration cannot join across databases, so this
 * runs from the jobs image, which can reach both.
 *
 * WHAT IT REPAIRS. Before the 2026-12-24 counting fix:
 *   - `/v1/messages?beta=true` (Claude Code) and other query-carrying paths
 *     were stored as route `unknown` — excluded from the prompt meter;
 *   - `/v1/messages/count_tokens` was stored as route `messages` — counted as
 *     an inference prompt;
 *   - failed calls (401/403/500) and `/v1/models` rows carried
 *     `prompt_count = 1` whenever the measured header was present.
 *
 * For a row whose stored values disagree with the derived ones it writes the
 * new `route` and `prompt_count` (only those two columns; every other ledger
 * fact is already correct). A row with no gateway log match is left alone and
 * reported.
 *
 * IDEMPOTENT. Only touches rows whose values disagree; re-running changes
 * nothing.
 *
 * Usage (repo root, on the VPS):
 *   docker compose run --rm --no-deps jobs node --experimental-transform-types \
 *     --import ./scripts/register-ts-resolve.mjs scripts/backfill-route-prompts.ts [--apply]
 * Without `--apply` it reports what it WOULD change and exits 0.
 */
import './env.mjs'; // MUST be first — see scripts/env.mjs.

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { log } from '@/lib/log';
import { routeForPath, mapRequestLogRow, logDb } from '@/lib/agentgateway/request-logs';
import { promptCountForSpendRow } from '@/lib/pricing/alias';

const APPLY = process.argv.includes('--apply');

interface LedgerRow {
  id: number;
  gateway_request_id: string;
  route: string;
  prompt_count: number;
  status_code: number | null;
  occurred_at: string;
}

interface LogRow {
  id: string;
  started_at: string;
  http_status: number | null;
  attributes_json: Record<string, unknown> | string | null;
}

interface Correction {
  id: number;
  gatewayRequestId: string;
  routeWas: string;
  routeNow: string;
  promptWas: number;
  promptNow: number;
}

async function fetchLogsByRequestIds(ids: string[]): Promise<Map<string, LogRow>> {
  const out = new Map<string, LogRow>();
  if (ids.length === 0) return out;

  // Batch by id to keep any single query bounded; a few hundred ids per
  // round is cheap on the log DB and does not hold a wide lock. postgres.js
  // expands a JS array in `ANY(${array})` into a real array parameter
  // (verified against the local log DB); `IN (${array})` does NOT — it reads
  // the array as a column list and fails.
  const BATCH = 200;
  const logSql = logDb();
  for (let i = 0; i < ids.length; i += BATCH) {
    const chunk = ids.slice(i, i + BATCH);
    const rows = await logSql<LogRow[]>`
      SELECT id::text, started_at, http_status, attributes_json
        FROM request_logs
       WHERE id::text = ANY(${chunk})
    `;
    for (const r of rows) out.set(String(r.id), r);
  }
  return out;
}

async function main(): Promise<void> {
  // Every row that has a call id is joinable to a log row. Rows without one
  // cannot be re-derived and are reported, not guessed.
  const rows = (await db.execute(sql`
    SELECT id, gateway_request_id, route, prompt_count, status_code, occurred_at
      FROM usage_records
     WHERE gateway_request_id IS NOT NULL
     ORDER BY occurred_at ASC
  `)) as unknown as LedgerRow[];

  log.info('backfill: starting', { rows: rows.length, apply: APPLY });
  if (rows.length === 0) {
    log.info('backfill: nothing to do');
    return;
  }

  const ids = rows.map((r) => r.gateway_request_id);
  const logsById = await fetchLogsByRequestIds(ids);
  log.info('backfill: gateway logs indexed', { indexed: logsById.size });

  const corrections: Correction[] = [];
  let noLogRow = 0;

  for (const r of rows) {
    const logRow = logsById.get(r.gateway_request_id);
    if (!logRow) {
      noLogRow++;
      continue;
    }

    const normalized = mapRequestLogRow({
      id: logRow.id,
      started_at: logRow.started_at,
      duration_ms: null,
      http_status: logRow.http_status,
      // other fields are unused by route/prompt derivation
      gen_ai_request_model: null,
      gen_ai_response_model: null,
      input_tokens: null,
      output_tokens: null,
      total_tokens: null,
      cost: null,
      cache_read_input_tokens: null,
      cache_creation_input_tokens: null,
      reasoning_tokens: null,
      time_to_first_token_ms: null,
      attributes_json: logRow.attributes_json,
    });

    const routeNow = routeForPath(normalized.path);
    const statusCode = normalized.statusCode ?? r.status_code;
    const promptNow = promptCountForSpendRow(routeNow, statusCode, {
      zaino_user_messages: normalized.attributes.zaino_user_messages ?? null,
    });

    if (routeNow === r.route && promptNow === r.prompt_count) continue;

    corrections.push({
      id: r.id,
      gatewayRequestId: r.gateway_request_id,
      routeWas: r.route,
      routeNow,
      promptWas: r.prompt_count,
      promptNow,
    });
  }

  for (const c of corrections.slice(0, 20)) {
    log.info('backfill: would correct', { ...c });
  }
  if (corrections.length > 20) {
    log.info('backfill: …more corrections', { remaining: corrections.length - 20 });
  }

  if (APPLY && corrections.length > 0) {
    for (const c of corrections) {
      await db.execute(sql`
        UPDATE usage_records
           SET route = ${c.routeNow},
               prompt_count = ${c.promptNow}
         WHERE id = ${c.id}
      `);
    }
    log.info('backfill: applied', { updated: corrections.length });
  }

  log.info('backfill: summary', {
    rows: rows.length,
    corrections: corrections.length,
    noLogRow,
    applied: APPLY,
  });

  if (!APPLY && corrections.length > 0) {
    log.info('backfill: dry run — re-run with --apply to write');
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error('backfill failed:', err);
    process.exit(1);
  },
);
