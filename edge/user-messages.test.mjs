/**
 * countUserMessages — one message sent by a human = 1.
 *
 * The cases here are the wire shapes the gateway actually serves, taken from
 * `edge/responses-shim.mjs` and the three published endpoints. Run:
 *
 *   node --test edge/user-messages.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  countUserMessages,
  promptId,
  userMessagesHeader,
  USER_MESSAGES_HEADER,
} from './user-messages.mjs';

const user = (text) => ({ role: 'user', content: text });
const assistant = (text) => ({ role: 'assistant', content: text });

/** Anthropic: an assistant turn that asks for a tool. */
const toolUse = {
  role: 'assistant',
  content: [{ type: 'tool_use', id: 'toolu_1', name: 'bash', input: {} }],
};

/** Anthropic: the user turn that carries the tool's output. */
const toolResult = (id = 'toolu_1') => ({
  role: 'user',
  content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }],
});

test('one message, one prompt — the case that matters', () => {
  assert.equal(countUserMessages({ messages: [user('hello')] }), 1);
  assert.equal(
    countUserMessages({ messages: [user('hello'), assistant('hi'), user('next')] }),
    1,
  );
});

test('a conversation replayed with no new message counts zero', () => {
  // The client re-sent history and added nothing human.
  assert.equal(
    countUserMessages({ messages: [user('a'), assistant('b'), user('c'), assistant('d')] }),
    0,
  );
});

test('an agent tool round trip is not a message', () => {
  // This is the production bug: the tool result is role:'user' on the
  // Anthropic wire, so a naive count bills it as a human message.
  assert.equal(countUserMessages({ messages: [user('run ls'), toolUse, toolResult()] }), 0);
  assert.equal(
    countUserMessages({ messages: [user('a'), toolUse, toolResult('t1'), toolUse, toolResult('t2')] }),
    0,
  );
});

test('a tool round trip followed by a new message counts one', () => {
  assert.equal(
    countUserMessages({ messages: [user('run ls'), toolUse, toolResult(), user('now build it')] }),
    1,
  );
});

test('openai chat: role "tool" is a tool result, not a user', () => {
  assert.equal(
    countUserMessages({
      messages: [
        user('hi'),
        { role: 'assistant', content: null },
        { role: 'tool', tool_call_id: 'x', content: 'result' },
      ],
    }),
    0,
  );
});

test('openai responses: function_call_output is a tool result', () => {
  assert.equal(
    countUserMessages({
      input: [
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hi' }] },
        { type: 'function_call', call_id: 'c1', name: 'f', arguments: '{}' },
        { type: 'function_call_output', call_id: 'c1', output: 'r' },
      ],
    }),
    0,
  );
  assert.equal(
    countUserMessages({
      input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hi' }] }],
    }),
    1,
  );
});

test('a user turn mixing text and a tool_result still counts as a message', () => {
  // Anthropic allows this shape; the human did speak.
  assert.equal(
    countUserMessages({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 't1', content: 'ok' },
            { type: 'text', text: 'and now do this' },
          ],
        },
      ],
    }),
    1,
  );
});

test('several human messages in one request all count', () => {
  assert.equal(countUserMessages({ messages: [user('a'), user('b'), user('c')] }), 3);
});

test('an empty user message is not a message', () => {
  // Nothing was written, so there is no prompt. A message with an image and
  // no text IS a message and must still count.
  assert.equal(countUserMessages({ messages: [{ role: 'user', content: '' }] }), 0);
  assert.equal(countUserMessages({ messages: [{ role: 'user', content: '   ' }] }), 0);
  assert.equal(countUserMessages({ messages: [{ role: 'user', content: [] }] }), 0);
  assert.equal(
    countUserMessages({
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', data: 'x' } }] }],
    }),
    1,
  );
  assert.equal(
    countUserMessages({
      messages: [{ role: 'user', content: [{ type: 'text', text: 'what is this' }, { type: 'image', source: {} }] }],
    }),
    1,
  );
});

test('empty and malformed bodies count zero, never throw', () => {
  assert.equal(countUserMessages({}), 0);
  assert.equal(countUserMessages({ messages: [] }), 0);
  assert.equal(countUserMessages(null), 0);
  assert.equal(countUserMessages(undefined), 0);
  assert.equal(countUserMessages({ messages: [null, 42, 'text'] }), 0);
  assert.equal(countUserMessages({ messages: 'not-an-array' }), 0);
});

test('a system prompt at the front does not change the answer', () => {
  assert.equal(
    countUserMessages({
      messages: [{ role: 'system', content: 'be brief' }, user('hello')],
    }),
    1,
  );
});

test('the header carries the count where the ledger reads it', () => {
  assert.equal(USER_MESSAGES_HEADER, 'x-litellm-spend-logs-metadata');
  const one = JSON.parse(userMessagesHeader({ messages: [user('hi')] }));
  assert.equal(one.zaino_user_messages, 1);
  const zero = JSON.parse(userMessagesHeader({ messages: [user('a'), toolUse, toolResult()] }));
  assert.equal(zero.zaino_user_messages, 0);
});


test('a retry of the same message gets the same prompt id', () => {
  // The portal re-sends an image turn in the chat dialect; SDKs retry on a
  // dropped connection. Both send the identical body, so both must collapse
  // to one prompt.
  const body = { model: 'smart', messages: [{ role: 'user', content: 'hello' }] };
  assert.equal(promptId(body), promptId(structuredClone(body)));
});

test('a genuine second message has a different id', () => {
  const first = { model: 'smart', messages: [{ role: 'user', content: 'hello' }] };
  const second = {
    model: 'smart',
    messages: [
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'hi' },
      { role: 'user', content: 'hello' },
    ],
  };
  assert.notEqual(promptId(first), promptId(second));
});

test('a different alias is a different id', () => {
  const msgs = [{ role: 'user', content: 'hello' }];
  assert.notEqual(promptId({ model: 'smart', messages: msgs }),
                  promptId({ model: 'frontier', messages: msgs }));
});

test('an agent loop produces one counted prompt across many bodies', () => {
  const history = [{ role: 'user', content: 'refactor' }];
  const ids = new Set();
  let counted = 0;
  for (let i = 0; i < 20; i += 1) {
    counted += countUserMessages({ messages: history });
    ids.add(promptId({ messages: history }));
    history.push({ role: 'assistant', content: [{ type: 'tool_use', id: `t${i}`, name: 'bash', input: {} }] });
    counted += countUserMessages({ messages: history });
    history.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${i}`, content: 'ok' }] });
    counted += countUserMessages({ messages: history });
  }
  assert.equal(counted, 1, 'one human message across 60 requests');
});

test('the header carries both the count and the id', () => {
  const parsed = JSON.parse(userMessagesHeader({ messages: [{ role: 'user', content: 'hi' }] }));
  assert.equal(parsed.zaino_user_messages, 1);
  assert.equal(typeof parsed.zaino_prompt_id, 'string');
  assert.equal(parsed.zaino_prompt_id.length, 32);
});


test('every wire format counts one human message exactly once', () => {
  const chat = {
    model: 'smart',
    messages: [
      { role: 'system', content: 'be brief' },
      { role: 'user', content: 'explain' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1' }] },
      { role: 'tool', tool_call_id: 'c1', content: 'out' },
      { role: 'user', content: 'fix it' },
    ],
  };
  const messages = {
    model: 'smart',
    system: 'be brief',
    messages: [
      { role: 'user', content: [{ type: 'text', text: 'explain' }] },
      { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'f', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'out' }] },
      { role: 'user', content: [{ type: 'text', text: 'fix it' }] },
    ],
  };
  const responses = {
    model: 'smart',
    instructions: 'be brief',
    input: [
      { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'explain' }] },
      { type: 'function_call', call_id: 'c1', name: 'f', arguments: '{}' },
      { type: 'function_call_output', call_id: 'c1', output: 'out' },
      { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'fix it' }] },
    ],
  };

  // One human message in each format, after a tool loop, equals one prompt.
  assert.equal(countUserMessages(chat), 1);
  assert.equal(countUserMessages(messages), 1);
  assert.equal(countUserMessages(responses), 1);
});


test('REPLAY INVARIANT: summed counts equal human messages typed', () => {
  // The property that makes a prompt plan honest: replay a conversation the
  // way a client sends it, request by request, and the SUM of counts across
  // every request must equal the number of messages the human wrote — for
  // every wire format and any tool-loop depth.
  const replay = (humanTurns, toolsPerTurn, fmt) => {
    const h = [];
    let total = 0;
    const body = () => (fmt === 'responses' ? { input: h } : { messages: h });
    for (let i = 0; i < humanTurns; i += 1) {
      if (fmt === 'anthropic') h.push({ role: 'user', content: [{ type: 'text', text: `m${i}` }] });
      else if (fmt === 'chat') h.push({ role: 'user', content: `m${i}` });
      else h.push({ type: 'message', role: 'user', content: [{ type: 'input_text', text: `m${i}` }] });
      total += countUserMessages(body());

      for (let t = 0; t < toolsPerTurn; t += 1) {
        if (fmt === 'anthropic') {
          h.push({ role: 'assistant', content: [{ type: 'tool_use', id: `t${i}_${t}`, name: 'x', input: {} }] });
          h.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${i}_${t}`, content: 'r' }] });
        } else if (fmt === 'chat') {
          h.push({ role: 'assistant', content: null, tool_calls: [{ id: `t${i}_${t}` }] });
          h.push({ role: 'tool', tool_call_id: `t${i}_${t}`, content: 'r' });
        } else {
          h.push({ type: 'function_call', call_id: `t${i}_${t}`, name: 'x', arguments: '{}' });
          h.push({ type: 'function_call_output', call_id: `t${i}_${t}`, output: 'r' });
        }
        total += countUserMessages(body());
      }
      if (fmt === 'anthropic') h.push({ role: 'assistant', content: [{ type: 'text', text: 'ok' }] });
      else if (fmt === 'chat') h.push({ role: 'assistant', content: 'ok' });
      else h.push({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'ok' }] });
    }
    return total;
  };

  for (const humans of [1, 3, 5, 20]) {
    for (const tools of [0, 2, 8]) {
      for (const fmt of ['anthropic', 'chat', 'responses']) {
        assert.equal(replay(humans, tools, fmt), humans,
          `${humans} messages x ${tools} tools in ${fmt} must sum to ${humans}`);
      }
    }
  }
});

test('a body ending on an assistant turn counts zero (regenerate)', () => {
  // The final answer is the RESPONSE, never in the next body. A body that ends
  // on an assistant turn is a regenerate, and must not bill the same message
  // again.
  const history = [
    { role: 'user', content: 'do it' },
    { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'x', input: {} }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] },
    { role: 'assistant', content: 'done' },
  ];
  assert.equal(countUserMessages({ messages: history }), 0);
});
