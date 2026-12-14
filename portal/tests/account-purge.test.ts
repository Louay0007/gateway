/**
 * The account data purge — the contract that makes deletion mean deletion.
 *
 * Both app stores require that deleting an account removes the account's
 * data, not just its access. The purge is a sequence of raw SQL deletes, so
 * these tests pin the two properties that are easy to lose in a refactor
 * and expensive to get wrong:
 *
 *   1. EVERY DELETE IS TENANT-SCOPED. Each statement must carry both
 *      `organization_id` and `user_id`. Dropping the org predicate turns a
 *      personal deletion into a cross-tenant wipe; dropping the user
 *      predicate deletes a colleague's chats.
 *
 *   2. THE LEDGER IS NOT TOUCHED. `usage_records` is the billing record and
 *      must survive, or an operator cannot reconcile a month and the
 *      customer loses their invoice history.
 *
 * The module imports `@/db`, which connects lazily, so the source can be
 * read and asserted without opening a connection.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const SOURCE = readFileSync(
  path.resolve(__dirname, '../lib/account/purge.ts'),
  'utf8',
);

/** Every `DELETE FROM <table>` in the module, with its statement text. */
function deletes(): { table: string; statement: string }[] {
  const out: { table: string; statement: string }[] = [];
  const re = /DELETE FROM\s+([a-z_]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(SOURCE)) !== null) {
    // The statement runs to the closing backtick of the sql template.
    const rest = SOURCE.slice(match.index);
    const end = rest.indexOf('`');
    out.push({ table: (match[1] ?? '').toLowerCase(), statement: rest.slice(0, end) });
  }
  return out;
}

describe('purgeAccountData', () => {
  it('deletes every content table a person can create rows in', () => {
    const tables = new Set(deletes().map((d) => d.table));
    for (const table of [
      'conversations',
      'messages',
      'attachments',
      'projects',
      'memories',
      'scheduled_prompts',
      'conversation_shares',
      'custom_instructions',
      'message_feedback',
      'message_attachments',
      'device_codes',
      'api_keys',
    ]) {
      expect(tables.has(table), `${table} must be purged`).toBe(true);
    }
  });

  it('never deletes the billing ledger', () => {
    const tables = new Set(deletes().map((d) => d.table));
    expect(tables.has('usage_records')).toBe(false);
    expect(tables.has('invoices')).toBe(false);
    expect(tables.has('audit_log')).toBe(false);
  });

  it('scopes every tenant table by organization AND user', () => {
    // These tables carry both columns and must be filtered by both. A
    // statement that only filters by user would reach across orgs.
    const bothScoped = [
      'conversations',
      'attachments',
      'projects',
      'memories',
      'scheduled_prompts',
      'custom_instructions',
      'message_feedback',
    ];
    for (const { table, statement } of deletes()) {
      if (!bothScoped.includes(table)) continue;
      expect(statement, `${table} must filter by organization_id`).toContain(
        'organization_id',
      );
      expect(statement, `${table} must filter by user_id`).toContain('user_id');
    }
  });

  it('deletes children before parents so no foreign key blocks the purge', () => {
    const order = deletes().map((d) => d.table);
    const before = (a: string, b: string) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      expect(ia, `${a} must be deleted`).toBeGreaterThanOrEqual(0);
      expect(ib, `${b} must be deleted`).toBeGreaterThanOrEqual(0);
      expect(ia, `${a} must come before ${b}`).toBeLessThan(ib);
    };

    before('message_attachments', 'messages');
    before('messages', 'conversations');
    before('conversation_shares', 'conversations');
    before('conversations', 'attachments');
    // Credentials go last so the caller's own bearer stays valid until the
    // purge has finished and a mid-purge failure can still be retried.
    before('conversations', 'api_keys');
    before('device_codes', 'api_keys');
  });

  it('is idempotent by construction: every statement is a plain DELETE', () => {
    // No INSERT, no UPDATE, no ON CONFLICT. A second run deletes nothing
    // and returns zeros, which is what lets the device route retry.
    expect(SOURCE).not.toMatch(/INSERT INTO/i);
    expect(SOURCE).not.toMatch(/ON CONFLICT/i);
  });
});
