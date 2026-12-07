/**
 * A line-wrapped base64 image must never be able to fail a conversation.
 *
 * THE INCIDENT. Postgres's `encode(bytea, 'base64')` is MIME base64: it
 * inserts a newline every 76 characters — 668 of them for one 38KB PNG.
 * `historyForModel` selected that value straight into an Anthropic
 * `image.source.data` field. Base64 with newlines is not base64 to the
 * upstream, which answered, identically on every attempt:
 *
 *   400 invalid_request_error "La requête a été rejetée par le modèle."
 *
 * LiteLLM retried the same deterministic 400 six times (`num_retries: 6`),
 * the portal mapped it to a 502, and the customer read "The gateway could
 * not complete the request. Try again in a moment." — advice that could
 * never work, because the poison was in the history and every new message
 * re-sent it. Eight conversations across six users were stuck; seven of them
 * had an image attached.
 *
 * The FIRST turn worked, which is what hid it: the live path encodes with
 * `Buffer.toString('base64')` (no wrapping), the replay path with the
 * database. A picture succeeded, then quietly made every follow-up fail.
 *
 * FOUR DEFENCES, each asserted below:
 *   1. the query strips the wrapping (`service.ts`)
 *   2. the wire gate strips it again and drops what is not base64 (`vision.ts`)
 *   3. an image rejected anyway is retried WITHOUT pictures (gateway.ts)
 *   4. the retry's dialect is reported, so the relay parses it correctly
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';

import { cleanBase64, imageBlockFromBase64, sniffImageMediaType } from '@/lib/chat/vision';
import { buildHistoryMessages } from '@/lib/chat/history';
import {
  streamChatCompletion,
  needsAnthropicWire,
  GatewayError,
  type WireMessage,
} from '@/lib/chat/gateway';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A real PNG signature plus filler, so the magic sniff finds a PNG. */
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(300, 0x41),
]);
const PNG_B64 = PNG_BYTES.toString('base64');

/** Exactly what Postgres's `encode(bytea,'base64')` returns. */
function mimeWrapped(data: string): string {
  return data.replace(/(.{76})/g, '$1\n') + '\n';
}

type Row = Parameters<typeof buildHistoryMessages>[0][number];
const row = (over: Partial<Row>): Row => ({ role: 'user', content: '', images: [], ...over });

// ── 1. The sanitizer ────────────────────────────────────────────────────
describe('cleanBase64', () => {
  it('removes the 76-column wrapping Postgres inserts', () => {
    const wrapped = mimeWrapped(PNG_B64);
    expect(wrapped).toContain('\n');
    expect(cleanBase64(wrapped)).toBe(PNG_B64);
  });

  it('leaves already-clean base64 byte-identical', () => {
    expect(cleanBase64(PNG_B64)).toBe(PNG_B64);
  });

  it('removes CRLF, spaces and tabs too', () => {
    expect(cleanBase64('iVBO\r\n Rw0K\tGgo=')).toBe('iVBORw0KGgo=');
  });

  it('refuses something that is not base64 at all', () => {
    expect(cleanBase64('not base64 — émoji 🎉')).toBeNull();
    // A truncated payload: the characters are legal but the length is not.
    expect(cleanBase64('iVBORw0KGgo')).toBeNull();
    expect(cleanBase64('')).toBeNull();
  });
});

describe('sniffImageMediaType', () => {
  it('reads PNG, JPEG, GIF and WebP from the bytes', () => {
    expect(sniffImageMediaType(PNG_B64)).toBe('image/png');
    expect(
      sniffImageMediaType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]).toString('base64')),
    ).toBe('image/jpeg');
    expect(
      sniffImageMediaType(Buffer.from('GIF89a......').toString('base64')),
    ).toBe('image/gif');
    const webp = Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('WEBPVP8 '),
    ]);
    expect(sniffImageMediaType(webp.toString('base64'))).toBe('image/webp');
  });

  it('returns null when the bytes are not an image', () => {
    expect(sniffImageMediaType(Buffer.from('just some text, not a picture').toString('base64')))
      .toBeNull();
  });

  it('trusts the bytes over a wrong declared type', () => {
    // The filename said .gif; the payload is a PNG. The upstream checks the
    // bytes, so a mismatch would be a 400 naming no field.
    const block = imageBlockFromBase64('image/gif', PNG_B64);
    expect(block?.source.media_type).toBe('image/png');
  });
});

describe('imageBlockFromBase64', () => {
  it('emits whitespace-free data for a wrapped input', () => {
    const block = imageBlockFromBase64('image/png', mimeWrapped(PNG_B64))!;
    expect(block).not.toBeNull();
    expect(block.source.data).toBe(PNG_B64);
    expect(block.source.data).not.toMatch(/\s/);
  });

  it('drops an unsendable payload instead of throwing', () => {
    expect(imageBlockFromBase64('image/png', '%%% not base64 %%%')).toBeNull();
    expect(imageBlockFromBase64('image/png', '')).toBeNull();
  });

  it('enforces the inline ceiling on the encoded length', () => {
    // 5MB of bytes → ~6.7MB encoded, above MAX_INLINE_IMAGE_BYTES * 1.4.
    const big = Buffer.concat([PNG_BYTES, Buffer.alloc(6 * 1024 * 1024, 0x41)]);
    expect(imageBlockFromBase64('image/png', big.toString('base64'))).toBeNull();
  });
});

// ── 2. The history builder ──────────────────────────────────────────────
describe('buildHistoryMessages — a wrapped row cannot reach the wire', () => {
  it('sends single-line base64 even when the row is MIME-wrapped', () => {
    const out = buildHistoryMessages([
      row({
        content: 'what is this?',
        images: [{ filename: 'shot.png', media_type: 'image/png', data: mimeWrapped(PNG_B64) }],
      }),
    ]);
    const parts = out[0]!.content as { type: string; source?: { data: string } }[];
    const image = parts.find((p) => p.type === 'image')!;
    expect(image.source!.data).not.toMatch(/\s/);
    expect(image.source!.data).toBe(PNG_B64);
  });

  it('drops a garbage payload and still answers the text', () => {
    // The picture is lost; the turn is not. A degraded answer beats the
    // permanent "try again in a moment" this bug produced.
    const out = buildHistoryMessages([
      row({
        content: 'what is this?',
        images: [{ filename: 'shot.png', media_type: 'image/png', data: '}{not base64' }],
      }),
    ]);
    expect(out[0]!.content).toBe('what is this?');
    expect(needsAnthropicWire(out)).toBe(false);
  });
});

// ── 3. The query ────────────────────────────────────────────────────────
describe('historyForModel — the source strips the wrapping', () => {
  const svc = readFileSync('lib/chat/service.ts', 'utf8');

  it('never selects a bare encode(…, base64)', () => {
    // The exact expression that shipped the bug.
    expect(svc).not.toMatch(/'data',\s*encode\(a\.content_bytes,\s*'base64'\)\)/);
  });

  it('strips the newline Postgres inserts', () => {
    // `chr(10)`, not `E'\n'`: the statement is a JS template literal, where
    // a backslash escape inside the SQL text is easy to get wrong and
    // impossible to read. chr(10) means exactly one character, always.
    expect(svc).toMatch(
      /replace\(encode\(a\.content_bytes,\s*'base64'\),\s*chr\(10\),\s*''\)/,
    );
  });
});

// ── 4. The last line of defence ─────────────────────────────────────────
/** A fetch stub that refuses the Animated body and accepts the chat one. */
function stubUpstream() {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
      if (String(url).includes('/v1/messages')) {
        return {
          ok: false,
          status: 400,
          headers: new Headers(),
          text: async () =>
            JSON.stringify({
              error: { type: 'invalid_request_error', message: 'La requête a été rejetée.' },
            }),
        } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        body: new ReadableStream({
          start(c) {
            c.enqueue(
              new TextEncoder().encode(
                'data: {"choices":[{"delta":{"content":"I cannot see it."}}]}\n\n',
              ),
            );
            c.close();
          },
        }),
      } as unknown as Response;
    }),
  );
  return calls;
}

const WITH_IMAGE: WireMessage[] = [
  {
    role: 'user',
    content: [
      { type: 'text', text: 'What colour is this?' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG_B64 } },
    ],
  },
];

describe('streamChatCompletion — a rejected image degrades, never fails', () => {
  it('retries without the picture instead of surfacing the 400', async () => {
    const calls = stubUpstream();
    const result = await streamChatCompletion({
      alias: 'fast',
      gatewayKey: 'sk-test',
      messages: WITH_IMAGE,
      signal: new AbortController().signal,
    });

    expect(calls).toHaveLength(2);
    expect(calls[0]!.url).toContain('/v1/messages');

    // The retry drops the image and SAYS so — a model asked about a picture
    // it cannot see must not invent one.
    const retried = calls[1]!.body as { messages: { role: string; content: unknown }[] };
    const body = JSON.stringify(retried);
    expect(body).not.toContain('base64');
    expect(body).toContain('could not be sent');

    // And the caller is told which dialect it actually got.
    expect(result.wire).toBe('chat');
  });

  it('reports the dialect so the relay parses the right frames', async () => {
    stubUpstream();
    const result = await streamChatCompletion({
      alias: 'fast',
      gatewayKey: 'sk-test',
      messages: WITH_IMAGE,
      signal: new AbortController().signal,
    });
    // Recomputed from the messages it would say 'anthropic' — and the relay
    // would then read chat frames with the Anthropic parser and stream a
    // blank answer with no error.
    expect(needsAnthropicWire(WITH_IMAGE)).toBe(true);
    expect(result.wire).toBe('chat');
  });

  it('a non-400 propagates untouched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 429,
        headers: new Headers(),
        text: async () => JSON.stringify({ error: { message: 'slow down' } }),
      }) as unknown as Response),
    );
    await expect(
      streamChatCompletion({
        alias: 'fast',
        gatewayKey: 'sk-test',
        messages: WITH_IMAGE,
        signal: new AbortController().signal,
      }),
    ).rejects.toBeInstanceOf(GatewayError);
  });

  it('a text-only turn still goes straight to chat completions', async () => {
    const calls = stubUpstream();
    const result = await streamChatCompletion({
      alias: 'fast',
      gatewayKey: 'sk-test',
      messages: [{ role: 'user', content: 'hello' }],
      signal: new AbortController().signal,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toContain('/v1/chat/completions');
    expect(result.wire).toBe('chat');
  });
});

describe('streamChatCompletion — an oversized image body degrades too', () => {
  it('retries without pictures on a 413, not just a 400', async () => {
    // Every past image is re-sent on every turn, so a conversation with a
    // few of them can exceed the body limit. That is the same class of
    // deterministic image rejection as a 400 and deserves the same answer.
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(String(url));
        if (String(url).includes('/v1/messages')) {
          return {
            ok: false,
            status: 413,
            headers: new Headers(),
            text: async () => JSON.stringify({ error: { message: 'request too large' } }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          body: new ReadableStream({ start(c) { c.close(); } }),
        } as unknown as Response;
      }),
    );

    const result = await streamChatCompletion({
      alias: 'fast',
      gatewayKey: 'sk-test',
      messages: WITH_IMAGE,
      signal: new AbortController().signal,
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain('/v1/chat/completions');
    expect(result.wire).toBe('chat');
  });
});
