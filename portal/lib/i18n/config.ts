/**
 * Locale registry — the one place a language is named.
 *
 * TWO LOCALES. English and French. Arabic was removed on 2026-12-13 (the
 * dictionary existed but never rendered; see docs/I18N-AUDIT-2026-12-13.md).
 * Adding a third is one entry here plus one dictionary module — nothing else
 * in the product names a language.
 *
 * WHERE THE CHOICE LIVES. A cookie (`zaino_lang`), not the URL. The product
 * has 53 routes and a shop with no SEO requirement per language; a
 * `/fr/...` prefix would mean rewriting every `href`, every `revalidate`
 * path and every redirect, and getting one wrong is a 404. A cookie keeps
 * every route stable and is what the existing `?lang=` checkout switch
 * already implies.
 *
 * FALLBACK IS ENGLISH, matching the codebase and the staff console. French is
 * the commercial default for Tunisia, so it is what the switcher shows as
 * selected when no cookie exists AND the browser asks for it.
 */

export const LOCALES = ['en', 'fr'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** The cookie that remembers the choice. `lax` so a link into the app keeps it. */
export const LOCALE_COOKIE = 'zaino_lang';

/** One year: a language preference that expires monthly is a mystery bug. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/**
 * Resolve a locale from the two things that can decide it.
 *
 * Order: an explicit cookie wins; then `Accept-Language`; then the default.
 * The query string is NOT consulted here — the checkout's `?lang=` predates
 * this and sets the cookie before rendering, so there is exactly one place
 * that reads a query parameter and it is visible in the page that does it.
 */
export function resolveLocale(
  cookieValue: string | undefined | null,
  acceptLanguage: string | undefined | null,
): Locale {
  if (isLocale(cookieValue)) return cookieValue;

  // `fr-CH,fr;q=0.9,en;q=0.8` → prefer the highest-weighted supported tag.
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
    const base = tag.split('-')[0];
    if (isLocale(base)) return base;
  }

  return DEFAULT_LOCALE;
}

/** BCP-47 tag for `<html lang>` and `date.toLocaleString`. */
export function htmlLang(locale: Locale): string {
  return locale === 'fr' ? 'fr-TN' : 'en';
}
