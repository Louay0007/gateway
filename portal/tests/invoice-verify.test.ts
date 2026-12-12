import { describe, it, expect } from 'vitest';

import {
  CODE128_PATTERNS,
  code128Latex,
  code128Runs,
  code128Symbols,
} from '@/lib/invoices/code128';
import {
  barcodeTokenFor,
  invoiceVerifySecret,
  nonceForInvoice,
  parseBarcodeToken,
  verifyBarcodeToken,
  type InvoiceIdentity,
} from '@/lib/invoices/verify';

const SECRET = 'a'.repeat(64);
const INV: InvoiceIdentity = {
  id: '00000000-0000-4000-8000-000000000042',
  number: 'ZA-2026-000042',
  totalMillimes: 70_000,
  issuedOn: '2026-12-12',
};
const OTHER: InvoiceIdentity = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'ZA-2026-000043',
  totalMillimes: 40_000,
  issuedOn: '2026-12-11',
};

describe('Code 128', () => {
  it('has the 107 standard patterns: 103 data, 3 start, 1 stop', () => {
    expect(CODE128_PATTERNS).toHaveLength(107);
    for (const p of CODE128_PATTERNS.slice(0, 106)) expect(p).toHaveLength(11);
    expect(CODE128_PATTERNS[106]).toHaveLength(13);
  });

  it('every pattern starts with a bar', () => {
    for (const p of CODE128_PATTERNS) expect(p[0]).toBe('1');
  });

  it('encodes start B, the data, the mod-103 checksum and stop', () => {
    // "AB" in Set B is 33, 34; checksum = (104 + 1×33 + 2×34) % 103 = 102.
    expect(code128Symbols('AB')).toEqual([104, 33, 34, 102, 106]);
  });

  it('refuses characters outside Set B instead of printing a wrong code', () => {
    expect(() => code128Symbols('é')).toThrow(/Set B/);
    expect(() => code128Symbols('a\nb')).toThrow(/Set B/);
  });

  it('runs sum to the symbol module count', () => {
    // One char: start (11) + data (11) + checksum (11) + stop (13).
    expect(code128Runs('A').reduce((a, b) => a + b, 0)).toBe(46);
  });

  it('renders vector rules, never an image', () => {
    const tex = code128Latex('ZA-2026-000042-K7Q2M9P3H8-A1B2C3D4E5');
    expect(tex).toContain('\\rule{');
    expect(tex).toContain('\\hspace');
    expect(tex).not.toContain('includegraphics');
  });
});

describe('the invoice code', () => {
  it('derives a nonce from the id: stable for one invoice, different across invoices', () => {
    expect(nonceForInvoice(INV.id)).toBe(nonceForInvoice(INV.id));
    expect(nonceForInvoice(INV.id)).not.toBe(nonceForInvoice(OTHER.id));
  });

  it('uses Crockford base32, so a typed code has no I, L, O or U', () => {
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    for (const c of nonceForInvoice(INV.id)) expect(alphabet).toContain(c);
  });

  it('round-trips: the printed code parses and verifies against its own invoice', () => {
    const parsed = parseBarcodeToken(barcodeTokenFor(SECRET, INV));
    expect(parsed).not.toBeNull();
    expect(parsed!.number).toBe(INV.number);
    expect(verifyBarcodeToken(SECRET, parsed!, INV)).toEqual({
      nonceOk: true,
      signatureOk: true,
    });
  });

  it('does not verify another invoice', () => {
    const parsed = parseBarcodeToken(barcodeTokenFor(SECRET, INV))!;
    expect(verifyBarcodeToken(SECRET, parsed, OTHER)).toEqual({
      nonceOk: false,
      signatureOk: false,
    });
  });

  it('detects a changed total, date or number', () => {
    const parsed = parseBarcodeToken(barcodeTokenFor(SECRET, INV))!;
    expect(verifyBarcodeToken(SECRET, parsed, { ...INV, totalMillimes: 69_999 }).signatureOk).toBe(false);
    expect(verifyBarcodeToken(SECRET, parsed, { ...INV, issuedOn: '2026-12-13' }).signatureOk).toBe(false);
    expect(verifyBarcodeToken(SECRET, parsed, { ...INV, number: 'ZA-2026-000099' }).signatureOk).toBe(false);
  });

  it('detects a swapped nonce', () => {
    const parsed = parseBarcodeToken(barcodeTokenFor(SECRET, INV))!;
    expect(verifyBarcodeToken(SECRET, { ...parsed, nonce: 'AAAAAAAAAA' }, INV).nonceOk).toBe(false);
  });

  it('refuses a different secret', () => {
    const parsed = parseBarcodeToken(barcodeTokenFor(SECRET, INV))!;
    expect(verifyBarcodeToken('b'.repeat(64), parsed, INV).signatureOk).toBe(false);
  });

  it('accepts a lowercased scan', () => {
    expect(parseBarcodeToken(barcodeTokenFor(SECRET, INV).toLowerCase())).not.toBeNull();
  });

  it('rejects malformed codes instead of guessing', () => {
    for (const bad of [
      '',
      'ZA-2026-000042',
      'ZA-2026-000042-TOO-SHORT',
      'ZA-2026-000042-AAAAAAAAAA',
      'INV-2026-000042-AAAAAAAAAA-BBBBBBBBBB',
      'ZA-26-000042-AAAAAAAAAA-BBBBBBBBBB',
    ]) {
      expect(parseBarcodeToken(bad), bad).toBeNull();
    }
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
});
