"use client";

/**
 * Client-side `t()`.
 *
 * WHY A PROVIDER AND NOT A GLOBAL. The locale is decided on the server from a
 * cookie; a client component that reads `document.cookie` would hydrate with
 * a different value on the first paint and flash the wrong language. The root
 * layout reads it once and passes it down, so server HTML and client
 * hydration agree.
 *
 * The dictionary is NOT shipped to the client by default — only the locale is.
 * String keys in a client component resolve through the same table the server
 * used, because `getDictionary` is a plain module import and both bundles
 * include it. That is a deliberate size trade: two dictionaries of ~200 keys
 * is a few KB, and the alternative (an API round trip per language switch) is
 * a flash of untranslated text on every navigation.
 */

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { DEFAULT_LOCALE, type Locale } from './config';
import { getDictionary } from './dictionaries';

interface I18nValue {
  locale: Locale;
  t: (key: string, vars?: Record<string, string>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const value = useMemo<I18nValue>(() => {
    const dict = getDictionary(locale);
    const fallback = getDictionary(DEFAULT_LOCALE);
    return {
      locale,
      t: (key, vars) => {
        const raw = dict[key] ?? fallback[key] ?? key;
        if (!vars) return raw;
        return raw.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
      },
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * The translator.
 *
 * Falls back to the default locale rather than throwing when used outside the
 * provider: a component rendered in a unit test or a storybook should print
 * English, not crash on a missing context.
 */
export function useT(): I18nValue['t'] {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx.t;
  const dict = getDictionary(DEFAULT_LOCALE);
  return (key, vars) => {
    const raw = dict[key] ?? key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
  };
}

/** The current locale, for a link that needs to keep it. */
export function useLocale(): Locale {
  return useContext(I18nContext)?.locale ?? DEFAULT_LOCALE;
}
