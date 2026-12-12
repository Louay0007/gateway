import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';

import {
  DEFAULT_TOLERANCE_SECONDS,
  hmacHex,
  signPayload,
  verifySignature,
} from '@/lib/webhooks/sign';

const SECRET = 'a'.repeat(64);
const BODY = JSON.stringify({ id: 'quota.threshold:x:80', type: 'quota.threshold' });
const NOW = 1_800_000_000;

describe('webhook signing', () => {
  it('produces the documented t=…,v1=… format', () => {
    const header = signPayload(SECRET, BODY, NOW);
    expect(header).toBe(`t=${NOW},v1=${hmacHex(SECRET, `${NOW}.${BODY}`)}`);
  });

  it('matches an independent HMAC computed the way the docs show', () => {
    // The public docs tell a customer to compute HMAC(secret, `${t}.${body}`).
    // This is that snippet, written independently of the implementation: if
    // the two ever disagree, the documented integration breaks.
    const header = signPayload(SECRET, BODY, NOW);
    const expected = createHmac('sha256', SECRET).update(`${NOW}.${BODY}`).digest('hex');
    expect(header.split('v1=')[1]).toBe(expected);
  });

  it('verifies a fresh, untampered delivery', () => {
    const header = signPayload(SECRET, BODY, NOW);
    expect(verifySignature(SECRET, header, BODY, { now: NOW })).toBe(true);
  });

  it('refuses a tampered body', () => {
    const header = signPayload(SECRET, BODY, NOW);
    expect(verifySignature(SECRET, header, BODY.replace('80', '95'), { now: NOW })).toBe(false);
  });

  it('refuses the wrong secret', () => {
    const header = signPayload(SECRET, BODY, NOW);
    expect(verifySignature('b'.repeat(64), header, BODY, { now: NOW })).toBe(false);
  });

  it('refuses a moved timestamp (the replay case)', () => {
    const header = signPayload(SECRET, BODY, NOW);
    // An attacker who changes `t` to make an old delivery look fresh breaks
    // the MAC, because t is part of the signed string.
    const moved = header.replace(`t=${NOW}`, `t=${NOW + 10}`);
    expect(verifySignature(SECRET, moved, BODY, { now: NOW + 10 })).toBe(false);
  });

  it('refuses a stale delivery even with a valid MAC', () => {
    const header = signPayload(SECRET, BODY, NOW);
    expect(
      verifySignature(SECRET, header, BODY, { now: NOW + DEFAULT_TOLERANCE_SECONDS + 1 }),
    ).toBe(false);
  });

  it('refuses a future timestamp beyond tolerance', () => {
    const header = signPayload(SECRET, BODY, NOW + 3600);
    expect(verifySignature(SECRET, header, BODY, { now: NOW })).toBe(false);
  });

  it('fails closed on malformed headers', () => {
    for (const bad of [null, undefined, '', 'v1=abc', `t=${NOW}`, `t=abc,v1=def`, 't=1,v2=zz']) {
      expect(verifySignature(SECRET, bad, BODY, { now: NOW })).toBe(false);
    }
  });
});
