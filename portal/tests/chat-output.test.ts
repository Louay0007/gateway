/**
 * Tool-call XML normalisation — the chat output regression guard.
 *
 * Real failing transcript (2026-12-22): a "build me an HTML landing page"
 * turn on `fast` came back as raw `<invoke name="write">\n<parameter
 * name="file_path">…</parameter>\n<parameter name="content"><!DOCTYPE html>…`
 * cut off by `finish_reason: length`. The XML was persisted verbatim, the
 * HTML inside it never became a fenced block, and no preview opened.
 *
 * These tests pin the three properties the fix relies on:
 *   1. whole-string normalisation turns the invoke into one fenced block;
 *   2. token-by-token streaming produces the SAME string, including when
 *      the tag or file_path is split across chunks;
 *   3. ordinary text with `<` in it passes through untouched, and the
 *      normaliser is idempotent.
 */
import { describe, expect, it } from 'vitest';
import {
  createOutputStreamNormalizer,
  hasToolCallSyntax,
  normalizeModelOutput,
} from '@/lib/chat/output';
import { findPreviewBlocks } from '@/lib/chat/artifacts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const HTML =
  '<!DOCTYPE html>\n<html lang="en">\n<head><title>Watch store</title></head>\n<body>' +
  '<section class="hero"><h1>Montres</h1></section>'.repeat(8) +
  '\n</body>\n</html>';

function invoke(filePath: string, content: string, name = 'write'): string {
  return (
    `I'll build the page.\n\n<invoke name="${name}">\n` +
    `<parameter name="file_path">${filePath}</parameter>\n` +
    `<parameter name="content">${content}\n</parameter>\n` +
    `</invoke>`
  );
}

function stream(text: string, chunk: number): string {
  const n = createOutputStreamNormalizer();
  let out = '';
  for (let i = 0; i < text.length; i += chunk) out += n.push(text.slice(i, i + chunk));
  return out + n.flush();
}

describe('normalizeModelOutput', () => {
  it('turns <invoke name="write"> into one fenced html block', () => {
    const input = invoke('/tmp/watch-landing/index.html', HTML);
    const out = normalizeModelOutput(input);
    expect(out).not.toContain('<invoke');
    expect(out).not.toContain('<parameter');
    expect(out).toContain('```html index.html\n<!DOCTYPE html>');
    expect(out).toContain('</html>\n```');
    expect(out.startsWith("I'll build the page.")).toBe(true);
  });

  it('handles a truncated invoke (finish_reason: length, no closing tags)', () => {
    const cut = invoke('/tmp/watch-landing/index.html', HTML).slice(0, -(HTML.length / 2));
    // Strip everything after the half-way point of the html body.
    const truncated = cut.slice(0, cut.length - 20);
    const out = normalizeModelOutput(truncated);
    expect(out).not.toContain('<invoke');
    expect(out).toContain('```html index.html\n<!DOCTYPE html>');
    expect(out.trimEnd().endsWith('```')).toBe(true);
  });

  it('chooses the fence language from the file extension', () => {
    expect(normalizeModelOutput(invoke('/x/styles.css', 'body{color:red}'))).toContain('```css styles.css');
    expect(normalizeModelOutput(invoke('/x/data.json', '{"a":1}'))).toContain('```json data.json');
    expect(normalizeModelOutput(invoke('/x/notes.md', '# hi'))).toContain('```markdown notes.md');
    expect(normalizeModelOutput(invoke('/x/main.py', 'print(1)'))).toContain('```python main.py');
  });

  it('leaves ordinary answers — including fenced blocks and < in prose — untouched', () => {
    const plain = 'x < y and a < b. Here is code:\n\n```html\n<div>ok</div>\n```\n\nDone.';
    expect(normalizeModelOutput(plain)).toBe(plain);
    expect(normalizeModelOutput('just text')).toBe('just text');
    const lt = 'Use 3 < 5 and that is all.';
    expect(normalizeModelOutput(lt)).toBe(lt);
  });

  it('is idempotent', () => {
    const once = normalizeModelOutput(invoke('/x/index.html', HTML));
    expect(normalizeModelOutput(once)).toBe(once);
  });

  it('drops a non-write invoke (no content parameter) instead of leaking it', () => {
    const readCall = `Let me check.\n\n<invoke name="read">\n<parameter name="path">a.txt</parameter>\n</invoke>\nDone.`;
    const out = normalizeModelOutput(readCall);
    expect(out).not.toContain('<invoke');
    expect(out).not.toContain('<parameter');
    expect(out).toContain('Let me check.');
    expect(out).toContain('Done.');
  });

  it('widens the fence when the body contains triple backticks', () => {
    const body = 'line\n```\ninner\n```\nend';
    const out = normalizeModelOutput(invoke('/x/notes.md', body));
    expect(out).toContain('````markdown notes.md');
    expect(out).toContain('````\n');
  });

  it('hasToolCallSyntax detects only an invoke opener', () => {
    expect(hasToolCallSyntax(invoke('/x/a.html', HTML))).toBe(true);
    expect(hasToolCallSyntax('normal answer with <b>')).toBe(false);
  });
});

describe('streaming equals whole-string', () => {
  const whole = invoke('/tmp/watch-landing/index.html', HTML);

  it('matches normalizeModelOutput at every chunk size, including inside tags', () => {
    const expected = normalizeModelOutput(whole);
    for (const size of [1, 2, 3, 7, 13, 40, 100, 500, 5000]) {
      expect(stream(whole, size), `chunk ${size}`).toBe(expected);
    }
  });

  it('matches for a truncated stream too', () => {
    const cut = whole.slice(0, whole.length - 80);
    const expected = normalizeModelOutput(cut);
    for (const size of [1, 3, 17, 250]) {
      expect(stream(cut, size), `chunk ${size}`).toBe(expected);
    }
  });

  it('matches for ordinary prose with < characters', () => {
    for (const text of ['a < b', '1 <b>bold</b> 2', 'if x<10 then y<20', 'plain']) {
      for (const size of [1, 2, 5]) {
        expect(stream(text, size), `${text} / ${size}`).toBe(text);
      }
    }
  });

  it('never emits a partial <invoke or </parameter marker', () => {
    const n = createOutputStreamNormalizer();
    let shown = '';
    for (let i = 0; i < whole.length; i += 2) {
      shown += n.push(whole.slice(i, i + 2));
      expect(shown).not.toMatch(/<(?:inv|invoke|para|param|parameter|par)\b/);
    }
    shown += n.flush();
    expect(shown).not.toMatch(/<\/parameter/);
  });
});

describe('a normalised reply feeds the preview panel', () => {
  it('the recovered fenced html block is detected as an html preview', () => {
    const out = normalizeModelOutput(invoke('/tmp/watch-landing/index.html', HTML));
    const blocks = findPreviewBlocks(out);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.kind).toBe('html');
    expect(blocks[0]!.content).toContain('<!DOCTYPE html>');
    expect(blocks[0]!.filename).toBe('index.html');
  });

  it('a raw (unfenced) HTML document in an old row is still detected', () => {
    const raw = `Here is your page:\n\n${HTML}\n\nEnjoy.`;
    const blocks = findPreviewBlocks(raw);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.kind).toBe('html');
    expect(blocks[0]!.content).toContain('<!DOCTYPE html>');
  });

  it('prose that merely mentions a tag does not spawn a preview', () => {
    expect(findPreviewBlocks('Use <html> at the top of the file.')).toEqual([]);
  });

  it('the captured broken transcript (msg1) recovers to a fenced html block', () => {
    const path = resolve(
      process.env.TMPDIR ?? '/tmp',
      'opencode/msg1.txt',
    );
    let raw = '';
    try {
      raw = readFileSync(path, 'utf8');
    } catch {
      // The temp capture is environment-specific; skip when absent.
      return;
    }
    const out = normalizeModelOutput(raw);
    expect(out).not.toContain('<invoke');
    expect(out).not.toContain('<parameter');
    expect(out).toContain('```html index.html');
    expect(findPreviewBlocks(out)[0]?.kind).toBe('html');
  });
});
