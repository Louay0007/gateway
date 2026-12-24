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
  it('the wall filters to API routes', () => {
    expect(wall).toContain("u.route IN ('messages','responses')");
  });

  it('the wall excludes the chat key, as a second belt', () => {
    expect(wall).toContain("SELECT id FROM api_keys WHERE kind = 'chat'");
  });

  it('a trial counts chat and API together', () => {
    expect(wall).toContain("kind === 'trial'");
    expect(wall).toContain('u.prompt_count = 0');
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
