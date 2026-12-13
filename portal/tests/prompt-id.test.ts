/**
 * The portal's prompt identity.
 *
 * Portal chat posts straight to agentgateway (lib/chat/gateway.ts) and
 * stamps x-zaino-prompt-id with the turn's row id; the access-log CEL
 * copies it into request_logs.attributes_json and the ledger counts
 * DISTINCT ids. A retry must therefore keep the same id (turn key), and
 * a body fingerprint is the fallback for callers without a row.
 */
import { describe, it, expect } from 'vitest';
import { promptId, userMessagesHeader, USER_MESSAGES_HEADER } from '@/lib/chat/prompt-id';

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

  it('uses the legacy metadata header name', () => {
    expect(USER_MESSAGES_HEADER).toBe('x-litellm-spend-logs-metadata');
  });
});
