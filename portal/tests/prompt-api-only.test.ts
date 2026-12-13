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

  it('the dashboard counts the same predicate', () => {
    // A single `promptsApi` aggregate in the dashboard bundle, filtered the
    // same way, is what keeps the screen and the wall honest. The bundle
    // qualifies with the table name, not the wall's `u` alias: its FROM is
    // Drizzle-generated with no alias, so `u.route` there is a runtime
    // missing-FROM-entry error (the bug this pin now also guards).
    expect(billing).toContain("usage_records.route in ('messages','responses')");
    expect(billing).toContain("select id from api_keys where kind = 'chat'");
    expect(billing).not.toContain('u.route in (');
    expect(billing).not.toContain('u.prompt_id');
  });

  it('the dashboard reports the API count, not the total', () => {
    // `promptsUsed` is what the paid prompt meter renders; it must be the
    // API figure so an unlimited-chat month does not appear to spend it.
    expect(billing).toContain('promptsUsed: promptLimit !== null ? usage.promptsApi : null');
  });

  it('chat rows still land in the ledger for cost (not removed)', () => {
    // The exclusion is in the COUNT, never in ingestion — chat is still
    // cost-tracked, just not prompt-metered.
    expect(wall).toContain('BILLABLE_TOKEN_COLUMNS');
  });
});
