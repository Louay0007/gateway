/**
 * The portal's prompt identity must match the edge's.
 *
 * Two request paths reach the same ledger: the edge (every customer key) and
 * the portal's own chat, which posts straight to LiteLLM. Both set
 * `x-litellm-spend-logs-metadata`, and the ledger counts DISTINCT ids — so if
 * the two disagreed on the same body, one message sent through the portal and
 * once through the API would look like two prompts.
 *
 * `edge/user-messages.mjs` is plain ESM outside the portal root, so it is read
 * as source here rather than imported. That keeps the assertion honest without
 * making the portal's typecheck the edge's problem — the same trade the
 * identity layer makes.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { promptId, userMessagesHeader, USER_MESSAGES_HEADER } from '@/lib/chat/prompt-id';

const EDGE_MODULE = join(process.cwd(), '..', 'edge', 'user-messages.mjs');

describe('promptId', () => {
  it('is stable for the same body — a retry is one prompt', () => {
    const body = { model: 'smart', messages: [{ role: 'user', content: 'hello' }] };
    expect(promptId(body)).toBe(promptId(structuredClone(body)));
  });

  it('differs for a genuine second message', () => {
    const first = { model: 'smart', messages: [{ role: 'user', content: 'hello' }] };
    const second = {
      model: 'smart',
      messages: [
        { role: 'user', content: 'hello' },
        { role: 'assistant', content: 'hi' },
        { role: 'user', content: 'hello' },
      ],
    };
    expect(promptId(first)).not.toBe(promptId(second));
  });

  it('is 32 hex characters, like the edge id', () => {
    expect(promptId({ messages: [] })).toMatch(/^[0-9a-f]{32}$/);
  });

  it('survives a missing or malformed body', () => {
    expect(() => promptId(null)).not.toThrow();
    expect(() => promptId({ messages: 'not-an-array' })).not.toThrow();
    expect(promptId(null)).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('userMessagesHeader', () => {
  it('always claims exactly one human message', () => {
    const parsed = JSON.parse(userMessagesHeader({ messages: [{ role: 'user', content: 'x' }] }));
    expect(parsed.zaino_user_messages).toBe(1);
  });

  it('prefers the turn key, so the image fallback keeps one id', () => {
    // The retry strips the pictures: a different body, the same typed message.
    const withImages = { model: 'smart', messages: [{ role: 'user', content: 'look at this' }] };
    const withoutImages = { model: 'smart', messages: [{ role: 'user', content: 'look at this' }] };
    const turnKey = '9f8b7c6d-1111-2222-3333-444455556666';

    const first = JSON.parse(userMessagesHeader(withImages, turnKey));
    const retry = JSON.parse(userMessagesHeader(withoutImages, turnKey));

    expect(first.zaino_prompt_id).toBe(turnKey);
    expect(retry.zaino_prompt_id).toBe(turnKey);
    expect(first.zaino_prompt_id).toBe(retry.zaino_prompt_id);
  });

  it('falls back to the body fingerprint without a turn key', () => {
    const body = { model: 'smart', messages: [{ role: 'user', content: 'x' }] };
    const parsed = JSON.parse(userMessagesHeader(body, null));
    expect(parsed.zaino_prompt_id).toBe(promptId(body));
  });

  it('uses the header name the edge uses', () => {
    expect(USER_MESSAGES_HEADER).toBe('x-litellm-spend-logs-metadata');
  });
});

describe('the portal and the edge agree', () => {
  it('names the same header', () => {
    const edge = readFileSync(EDGE_MODULE, 'utf8');
    expect(edge).toContain(`'${USER_MESSAGES_HEADER}'`);
  });

  it('hashes the same shape (model + messages, sha256, 32 chars)', () => {
    const edge = readFileSync(EDGE_MODULE, 'utf8');
    // The two properties that make the ids comparable.
    expect(edge).toContain('createHash');
    expect(edge).toContain("digest('hex').slice(0, 32)");
    expect(edge).toContain('model: (body && typeof body === \'object\' && body.model) || null');
  });
});
