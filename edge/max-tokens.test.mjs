/**
 * Reasoning headroom, and the empty answer it prevents.
 *
 * The failure this guards is the one a customer reported on 2026-11-28: `max_tokens: 512`
 * returned `content: []` with the tokens billed, because reasoning is drawn from
 * the same budget before any answer is written. The portal had fixed this in
 * November; the edge — the surface every customer key actually calls — had not.
 *
 * `node --test edge/max-tokens.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_OUTPUT_TOKENS,
  REASONING_HEADROOM,
  applyReasoningHeadroom,
  withReasoningHeadroom,
} from './max-tokens.mjs';
import { emptyAnswerFailure, budgetExhaustedMessage } from './empty-answer.mjs';

test('a cap below the reasoning floor is raised to a value that can answer', () => {
  // The exact reported case: 512 tokens, empty reply.
  assert.equal(withReasoningHeadroom(512), 512 + REASONING_HEADROOM);
  assert.equal(withReasoningHeadroom(1000), 1000 + REASONING_HEADROOM);
  assert.equal(withReasoningHeadroom(2000), 2000 + REASONING_HEADROOM);
});

test('the raise is additive, not proportional, and never below 4000', () => {
  // A small cap needs the same absolute headroom as a large one; a multiplier
  // would leave 512 exactly as starved as it already was.
  assert.equal(REASONING_HEADROOM, 4000);
  for (const cap of [1, 16, 128, 512, 999]) {
    assert.equal(withReasoningHeadroom(cap) - cap, REASONING_HEADROOM, String(cap));
  }
});

test('a cap near the ceiling clamps instead of exceeding it', () => {
  // Above max_output_tokens the upstream rejects the request outright, so a
  // large customer cap must not be pushed over the line.
  assert.equal(withReasoningHeadroom(MAX_OUTPUT_TOKENS), MAX_OUTPUT_TOKENS);
  assert.equal(withReasoningHeadroom(64000), MAX_OUTPUT_TOKENS);
  // Just under the point where headroom would cross the ceiling: it still fits.
  assert.equal(withReasoningHeadroom(61000), 65000);
  assert.equal(withReasoningHeadroom(62000), MAX_OUTPUT_TOKENS);
  assert.equal(withReasoningHeadroom(60000), 60000 + REASONING_HEADROOM);
});

test('a missing or nonsense cap is left for the upstream to judge', () => {
  // Never invent a cap: absent means "deployment default", and rewriting it
  // would override a deliberate choice LiteLLM already made.
  for (const value of [undefined, null, '512', NaN, Infinity, 0, -5]) {
    assert.equal(withReasoningHeadroom(value), value, String(value));
  }
});

test('both cap spellings are raised, on a new body', () => {
  const body = { model: 'fast', messages: [], max_tokens: 512, max_completion_tokens: 512 };
  const { body: out, changed } = applyReasoningHeadroom(body);

  assert.equal(changed, true);
  assert.equal(out.max_tokens, 4512);
  assert.equal(out.max_completion_tokens, 4512);
  // The caller's object is not mutated (the edge may still need the original).
  assert.equal(body.max_tokens, 512);
  assert.notEqual(out, body);
});

test('a body with no cap is passed through untouched', () => {
  const body = { model: 'fast', messages: [{ role: 'user', content: 'hi' }] };
  const { body: out, changed } = applyReasoningHeadroom(body);
  assert.equal(changed, false);
  assert.equal(out, body);
});

test('a non-object body is not touched', () => {
  for (const value of [null, undefined, 'x', 42, []]) {
    assert.deepEqual(applyReasoningHeadroom(value), { body: value, changed: false });
  }
});

// ── The empty answer ────────────────────────────────────────────────────

test('an empty chat reply terminated by the budget becomes a failure', () => {
  const raw = JSON.stringify({
    id: 'x',
    choices: [{ index: 0, message: { role: 'assistant', content: '' }, finish_reason: 'length' }],
    usage: { prompt_tokens: 12, completion_tokens: 512, completion_tokens_details: { reasoning_tokens: 512 } },
  });
  assert.equal(emptyAnswerFailure('chat', raw, 'fast'), budgetExhaustedMessage('fast'));
});

test('an empty messages reply terminated by max_tokens becomes a failure', () => {
  const raw = JSON.stringify({ id: 'x', type: 'message', content: [], stop_reason: 'max_tokens' });
  assert.ok(emptyAnswerFailure('messages', raw, 'smart'));
});

test('the failure names the cause, the billing, and the fix', () => {
  const text = budgetExhaustedMessage('fast');
  assert.match(text, /reasoning/i);
  assert.match(text, /billed/i);
  assert.match(text, /max_tokens/i);
});

test('a real answer is never touched, even when truncated', () => {
  // Present-but-cut-off is still an answer the customer can use.
  const raw = JSON.stringify({
    choices: [{ index: 0, message: { content: 'The function returns' }, finish_reason: 'length' }],
  });
  assert.equal(emptyAnswerFailure('chat', raw, 'fast'), null);
});

test('a tool-calling turn with no text is a normal turn', () => {
  // The payload was the call, not the prose. Replacing it would break agents.
  const chatRaw = JSON.stringify({
    choices: [{
      index: 0,
      message: { content: '', tool_calls: [{ id: 't', type: 'function', function: { name: 'read_file', arguments: '{}' } }] },
      finish_reason: 'tool_calls',
    }],
  });
  assert.equal(emptyAnswerFailure('chat', chatRaw, 'fast'), null);

  const msgRaw = JSON.stringify({
    content: [{ type: 'tool_use', id: 't', name: 'read_file', input: {} }],
    stop_reason: 'tool_use',
  });
  assert.equal(emptyAnswerFailure('messages', msgRaw, 'fast'), null);
});

test('a deliberate empty stop is not a budget failure', () => {
  // The model chose silence; that is a product question, not this bug.
  const raw = JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] });
  assert.equal(emptyAnswerFailure('chat', raw, 'fast'), null);
});

test('an error body and an unparseable body are forwarded, never replaced', () => {
  assert.equal(emptyAnswerFailure('chat', JSON.stringify({ error: { message: 'bad key' } }), 'fast'), null);
  assert.equal(emptyAnswerFailure('chat', 'not json at all', 'fast'), null);
  assert.equal(emptyAnswerFailure('chat', '<html>502</html>', 'fast'), null);
});

test('a reasoning block with no text block is still an empty answer', () => {
  // /v1/messages can return a thinking block plus nothing else; the customer
  // has nothing to read, which is the same failure in a different shape.
  const raw = JSON.stringify({ content: [], stop_reason: 'max_tokens' });
  assert.ok(emptyAnswerFailure('messages', raw, 'frontier'));
});
