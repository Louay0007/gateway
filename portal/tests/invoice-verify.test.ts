import { describe, it, expect } from 'vitest';

import {
  SEAL_VERSION,
  invoiceVerifyBaseUrl,
  invoiceVerifySecret,
  parseSealParams,
  sealMessage,
  sealOf,
  sealQuery,
  signSeal,
  verifySeal,
} from '@/lib/invoices/verify';

const SECRET = 'a'.repeat(64);
const SEAL = sealOf('ZA-2026-000042', 70_000, '2026-12-12');

describe('invoice seal', () => {
  it('signs the four fields in one canonical message', () => {
    expect(sealMessage(SEAL)).toBe('v1|ZA-2026-000042|70000|2026-12-12');
  });

  it('round-trips: a fresh signature verifies', () => {
    expect(verifySeal(SECRET, SEAL, signSeal(SECRET, SEAL))).toBe(true);
  });

  it('is 22 base64url characters (16 bytes)', () => {
    expect(signSeal(SECRET, SEAL)).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it('refuses every tampered field', () => {
    const sig = signSeal(SECRET, SEAL);
    expect(verifySeal(SECRET, { ...SEAL, number: 'ZA-2026-000043' }, sig)).toBe(false);
    expect(verifySeal(SECRET, { ...SEAL, totalMillimes: 69_999 }, sig)).toBe(false);
    expect(verifySeal(SECRET, { ...SEAL, issuedOn: '2026-12-13' }, sig)).toBe(false);
  });

  it('refuses another secret', () => {
    expect(verifySeal('b'.repeat(64), SEAL, signSeal(SECRET, SEAL))).toBe(false);
  });

  it('fails closed on empty or wrong-length values', () => {
    expect(verifySeal('', SEAL, signSeal(SECRET, SEAL))).toBe(false);
    expect(verifySeal(SECRET, SEAL, '')).toBe(false);
    expect(verifySeal(SECRET, SEAL, 'short')).toBe(false);
  });

  it('is deterministic: the same fields never produce two signatures', () => {
    expect(signSeal(SECRET, SEAL)).toBe(signSeal(SECRET, SEAL));
  });
});

describe('the verification link', () => {
  const params = Object.fromEntries(sealQuery(SEAL, signSeal(SECRET, SEAL)));

  it('carries version, number, total, date and signature', () => {
    expect(params).toEqual({
      v: SEAL_VERSION,
      n: 'ZA-2026-000042',
      t: '70000',
      d: '2026-12-12',
      s: signSeal(SECRET, SEAL),
    });
  });

  it('parses back into the same seal', () => {
    const parsed = parseSealParams(params);
    expect(parsed).not.toBeNull();
    expect(parsed!.seal).toEqual(SEAL);
    expect(verifySeal(SECRET, parsed!.seal, parsed!.signature)).toBe(true);
  });

  it('rejects malformed links instead of guessing', () => {
    const bad = [
      {},
      { ...params, v: '2' },
      { ...params, n: 'INV-1' },
      { ...params, t: '-1' },
      { ...params, t: '7.5' },
      { ...params, d: '12/12/2026' },
      { ...params, s: 'too-short' },
      { ...params, s: 'not base64url at all!!' },
    ];
    for (const p of bad) expect(parseSealParams(p)).toBeNull();
  });

  it('takes the first value of a repeated query parameter', () => {
    expect(parseSealParams({ ...params, n: ['ZA-2026-000042', 'ZA-2026-000099'] })?.seal.number).toBe(
      'ZA-2026-000042',
    );
  });
});

describe('the seal configuration', () => {
  it('refuses a missing or too-short secret', () => {
    expect(invoiceVerifySecret({})).toBeNull();
    expect(invoiceVerifySecret({ INVOICE_VERIFY_SECRET: '   ' })).toBeNull();
    expect(invoiceVerifySecret({ INVOICE_VERIFY_SECRET: 'short' })).toBeNull();
  });

  it('accepts a real one', () => {
    expect(invoiceVerifySecret({ INVOICE_VERIFY_SECRET: SECRET })).toBe(SECRET);
  });

  it('defaults the base URL to the portal and allows an override', () => {
    expect(invoiceVerifyBaseUrl({})).toBe('https://zaino-ai.com');
    expect(invoiceVerifyBaseUrl({ INVOICE_VERIFY_BASE_URL: 'https://staging.example' })).toBe(
      'https://staging.example',
    );
  });
});
