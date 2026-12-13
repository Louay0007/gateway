/**
 * The i18n guards.
 *
 * THE BUG THIS PREVENTS, CONCRETELY. The previous billing dictionary defined
 * 87 keys under one prefix while every call site asked for another. `t()`
 * falls back to the key name, so all 62 labels on the payment page rendered as
 * `d17.proof_title` and nothing failed — no test, no type error, no build
 * warning. This file is the assertion that would have caught it in one line.
 *
 * Three checks:
 *   1. FR and EN have exactly the same key set.
 *   2. Every `t('...')` literal in the UI exists in the dictionary.
 *   3. Locale resolution follows the documented order.
 */

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_LOCALE, LOCALES, isLocale, resolveLocale, htmlLang } from '@/lib/i18n/config';
import { DICTIONARY_KEYS, getDictionary } from '@/lib/i18n/dictionaries';

describe('the dictionaries', () => {
  const en = getDictionary('en');
  const fr = getDictionary('fr');

  it('has French for every English key', () => {
    const missing = DICTIONARY_KEYS.filter((k) => !(k in fr));
    expect(missing, `keys missing from FR: ${missing.join(', ')}`).toEqual([]);
  });

  it('has no French key the English is missing', () => {
    const enKeys = new Set(DICTIONARY_KEYS);
    const extra = Object.keys(fr).filter((k) => !enKeys.has(k));
    expect(extra, `keys only in FR: ${extra.join(', ')}`).toEqual([]);
  });

  it('has no empty values', () => {
    for (const locale of LOCALES) {
      const dict = getDictionary(locale);
      const empty = Object.entries(dict).filter(([, v]) => v.trim() === '');
      expect(empty.map(([k]) => k), `empty values in ${locale}`).toEqual([]);
    }
  });

  it('uses the same placeholders in both languages', () => {
    // `{count}` in English and `{compte}` in French is a runtime string that
    // prints the literal `{compte}` to a user and passes every other check.
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of DICTIONARY_KEYS) {
      expect(holes(fr[key] ?? ''), `placeholder drift in ${key}`).toEqual(holes(en[key] ?? ''));
    }
  });

  it('namespaces every key by area', () => {
    // A bare key (`"title"`) has no owner and collides on the second use.
    for (const key of DICTIONARY_KEYS) {
      expect(key, `${key} is not namespaced`).toMatch(/^[a-z][a-zA-Z]*\.[a-zA-Z0-9.]+$/);
    }
  });
});

describe('every UI key literal resolves', () => {
  const PORTAL = join(process.cwd());
  const ROOTS = ['app', 'components'];
  const en = getDictionary('en');

  function files(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (['node_modules', '.next', 'tmp', 'backups'].includes(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) files(p, out);
      else if (/\.(tsx?|ts)$/.test(name)) out.push(p);
    }
    return out;
  }

  const uiFiles = ROOTS.flatMap((r) => files(join(PORTAL, r)));

  /**
   * A key literal looks like `t('nav.dashboard')` or `useT()('keys.title')`.
   * Only the FIRST argument of a `t(` call is read — a second string argument
   * is a variable value, not a key.
   *
   * The namespace prefix list is what makes this precise: `t('en')` inside an
   * unrelated helper is not a translation key, and matching every string
   * would flood the test with false positives.
   */
  const KEY_RE = /\bt\(\s*['"]([a-z][a-zA-Z]+\.[a-zA-Z0-9_.]+)['"]/g;
  const NAMESPACES = new Set(DICTIONARY_KEYS.map((k) => k.split('.')[0]));

  function keyLiterals(src: string): string[] {
    const found: string[] = [];
    for (const m of src.matchAll(KEY_RE)) {
      const key = m[1]!;
      // Only treat it as an i18n key when its namespace is one the dictionary
      // actually uses. This keeps `t('a.b')` in an unrelated module out.
      if (NAMESPACES.has(key.split('.')[0]!)) found.push(key);
    }
    return found;
  }

  it('finds key literals at all — a broken regex would otherwise pass silently', () => {
    const total = uiFiles.reduce((n, f) => n + keyLiterals(readFileSync(f, 'utf8')).length, 0);
    expect(total, 'no t() keys found in the UI — the scan is broken').toBeGreaterThan(0);
  });

  it('has no key literal missing from the dictionary', () => {
    const missing: string[] = [];
    for (const file of uiFiles) {
      for (const key of keyLiterals(readFileSync(file, 'utf8'))) {
        if (!(key in en)) missing.push(`${key}  (${file.replace(PORTAL, '')})`);
      }
    }
    expect(missing, `keys used but not defined:\n${missing.join('\n')}`).toEqual([]);
  });
});

describe('locale resolution', () => {
  it('prefers the cookie over the browser header', () => {
    expect(resolveLocale('fr', 'en-US,en;q=0.9')).toBe('fr');
    expect(resolveLocale('en', 'fr-FR,fr;q=0.9')).toBe('en');
  });

  it('ignores an unsupported cookie and falls through to the header', () => {
    expect(resolveLocale('de', 'fr-CH,fr;q=0.9,en;q=0.8')).toBe('fr');
  });

  it('picks the highest-weighted supported tag, not the first', () => {
    expect(resolveLocale(null, 'de-DE,de;q=0.9,fr;q=0.8,en;q=0.7')).toBe('fr');
    expect(resolveLocale(null, 'ja-JP,en;q=0.5')).toBe('en');
  });

  it('defaults when nothing is stated', () => {
    expect(resolveLocale(null, null)).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(undefined, '')).toBe(DEFAULT_LOCALE);
    expect(DEFAULT_LOCALE).toBe('en');
  });

  it('accepts only the two shipped locales', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('fr')).toBe(true);
    expect(isLocale('ar')).toBe(false);
    expect(isLocale('EN')).toBe(false);
    expect(isLocale(null)).toBe(false);
  });

  it('trades the locale for a BCP-47 tag', () => {
    expect(htmlLang('fr')).toBe('fr-TN');
    expect(htmlLang('en')).toBe('en');
  });
});
