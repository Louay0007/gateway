/**
 * The PDF/image guard now lives in a CEL transformation on every chat
 * model in config/agentgateway/config.yaml (the webhook payload is a
 * text-only projection — verified live against the v1.8.1 binary — so
 * the guardrail webhook physically cannot see document blocks).
 *
 * This pins the config shape; the behaviour itself (document blocks
 * dropped or replaced with the note, tool history intact, plain-string
 * content untouched) was smoke-verified against the binary + logging
 * upstream on 2026-12-13. See docs/agentgateway-migration.md §3.3.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const cfg = readFileSync(join(process.cwd(), '..', 'config', 'agentgateway', 'config.yaml'), 'utf8');

describe('agentgateway PDF/image guard (CEL transformation)', () => {
  it('every chat model filters document and remote-image blocks', () => {
    const chatModels = ['fast', 'smart', 'frontier', 'fable', 'claude-fast', 'claude-smart', 'claude-frontier', 'claude-fable'];
    for (const name of chatModels) {
      const start = cfg.indexOf(`- name: ${name}`);
      expect(start, `${name} configured`).toBeGreaterThan(-1);
      const block = cfg.slice(start, start + 2600);
      expect(block, `${name} carries the messages filter`).toContain('llmRequest.messages.map');
      expect(block, `${name} drops document blocks`).toContain('"document"');
      expect(block, `${name} drops remote image blocks`).toContain('"url"');
      expect(block, `${name} replaces an emptied message with the note`).toContain('Attachment removed by the gateway');
    }
  });

  it('the emptied-message note tells the model what happened', () => {
    expect(cfg).toContain('cannot read PDF documents or remote image links');
    expect(cfg).toContain('attach the pages as inline images');
  });
});
