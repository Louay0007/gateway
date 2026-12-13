import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('reasoning headroom', () => {
  const src = readFileSync('lib/chat/gateway.ts','utf8');
  it('adds 4000 to a customer cap and never exceeds the deployment ceiling', () => {
    expect(src).toContain('const REASONING_HEADROOM = 4000');
    expect(src).toMatch(/Math\.min\(cap \+ REASONING_HEADROOM, 65536\)/);
  });
  it('is applied wherever a customer cap is forwarded', () => {
    // Both wire paths must use it, or one endpoint silently truncates.
    // The streaming paths resolve the cap through the per-alias default
    // first (2026-12-13 audit), so the headroom call wraps
    // `input.maxOutputTokens ?? defaultOutputCap(input.alias)` at three
    // sites: the Anthropic body once, the chat body twice (guard + value).
    // completeOnce (memory extraction, scheduled prompts) forwards the
    // caller's explicit cap only, and keeps the bare form.
    expect(
      src.match(/withHeadroom\(input\.maxOutputTokens \?\? defaultOutputCap\(input\.alias\)\)/g)?.length,
    ).toBe(3);
    expect(src.match(/withHeadroom\(input\.maxOutputTokens\)/g)?.length).toBe(1);
    expect(src).not.toMatch(/max_tokens: input\.maxOutputTokens\b/);
  });
});
