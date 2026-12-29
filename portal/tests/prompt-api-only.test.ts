import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * "Prompts meter the API only" (0066) is one SQL predicate, repeated in two
 * files that MUST agree: the wall and the dashboard. If they diverge, the
 * screen shows a different number than the gateway enforces — the exact
 * drift the file-level comment warns about.
 *
 * Source-pinned rather than executed: the property is "both count API rows
 * and exclude chat", which holds regardless of which plan a test constructs.
 */
const wall = readFileSync('lib/entitlements/allowed-models.ts', 'utf8');
const billing = readFileSync('lib/billing/service.ts', 'utf8');

describe('the prompt wall counts the API only', () => {
  it('the wall admits only SUCCESSFUL inference rows', () => {
    // Corrected 2026-12-24: failures (401/403/500) and non-inference routes
    // (models, count_tokens) never spend a prompt, whatever headers came in.
    expect(wall).toContain('u.status_code >= 200 AND u.status_code < 300');
    expect(wall).toContain("u.route IN ('chat','messages','responses','chat_completions')");
  });

  it('the wall counts only HUMAN turns (prompt_count > 0)', () => {
    // The portal's background memory-extraction calls and agent tool
    // continuations carry prompt_count = 0; their prompt_id must not be
    // COUNTed as a distinct human prompt.
    expect(wall).toContain('WHEN u.prompt_count > 0 THEN u.prompt_id');
  });

  it('the wall excludes the chat key for paid, not chat routes', () => {
    // Paid chat is unlimited because its rows are billed on the portal's
    // own chat key. An SDK calling /v1/chat/completions is API traffic and
    // must count against the allowance.
    expect(wall).toContain("k.kind = 'chat'");
    expect(wall).toContain('k.id = u.api_key_id');
  });

  it('a chat turn with no resolved key still never spends a prompt', () => {
    // The collector can leave api_key_id NULL; the hash fallback keeps a
    // chat turn from eating a prompt when it does.
    expect(wall).toContain('u.api_key_id IS NULL AND k.key_hash = u.upstream_key_hash');
  });

  it('a trial counts chat and API together', () => {
    expect(wall).toContain("kind === 'trial'");
    expect(wall).toContain('const keyFilter');
  });

  it('the dashboard reads the wall rather than counting again', () => {
    expect(billing).toContain('getAllowedModels(organizationId, userId)');
    expect(billing).toContain('promptsUsed: wall.promptsUsed');
    expect(billing).not.toContain('promptsApi');
  });

  it('chat rows still land in the ledger for cost (not removed)', () => {
    // The exclusion is in the COUNT, never in ingestion — chat is still
    // cost-tracked, just not prompt-metered.
    expect(wall).toContain('BILLABLE_TOKEN_COLUMNS');
  });
});
