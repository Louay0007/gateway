/**
 * Server-side locale + `t()`.
 *
 * WHY A FUNCTION AND NOT A CONTEXT. Server components cannot use React
 * context, and threading a `lang` prop through 53 pages would touch every
 * signature. This reads the cookie on the server, so any server component
 * calls `const t = await getT()` and gets a translator bound to the request.
 *
 * CACHED PER REQUEST. `cache()` is React's request-scoped memo, so the cookie
 * is read once per render even though the shell, the page and three panels
 * all ask for it. Without it, Next's own instrumentation warns about
 * dynamic-cookie reads in a hot path.
 */

import { cookies, headers } from 'next/headers';
import { cache } from 'react';

import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  htmlLang,
  isLocale,
  resolveLocale,
  type Locale,
} from './config';
import { getDictionary } from './dictionaries';

export interface RequestLocale {
  locale: Locale;
  /** BCP-47 tag for `<html lang>` and Intl formatting. */
  tag: string;
}

const readLocale = cache(async (): Promise<Locale> => {
  try {
    const jar = await cookies();
    const fromCookie = jar.get(LOCALE_COOKIE)?.value;
    if (isLocale(fromCookie)) return fromCookie;

    // Only look at the header when the cookie is absent — the header parse is
    // the expensive half and a returning visitor never needs it.
    const h = await headers();
    return resolveLocale(null, h.get('accept-language'));
  } catch {
    // `cookies()` and `headers()` throw outside a request scope. The default
    // is the only honest answer there.
    return DEFAULT_LOCALE;
  }
});

/** The locale for the current request. */
export async function getLocale(): Promise<RequestLocale> {
  const locale = await readLocale();
  return { locale, tag: htmlLang(locale) };
}

/**
 * A translator bound to the current request.
 *
 * Returns a callable with the same shape as the client hook's `t`, so a
 * component can be moved between server and client without rewriting its
 * call sites.
 */
export async function getT(): Promise<{
  t: (key: string, vars?: Record<string, string>) => string;
  locale: Locale;
  tag: string;
}> {
  const locale = await readLocale();
  const dict = getDictionary(locale);
  const t = (key: string, vars?: Record<string, string>): string => {
    const raw = dict[key] ?? getDictionary(DEFAULT_LOCALE)[key] ?? key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
  };
  return { t, locale, tag: htmlLang(locale) };
}

export { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale, type Locale };
