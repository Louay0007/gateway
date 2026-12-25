/**
 * Server messages, translated where they are shown.
 *
 * Services and API routes answer in English: that is the contract API clients
 * and tests read. The `msg.*` entries hold those sentences verbatim, so the UI
 * looks one up by its English text and prints the reader's language. A sentence
 * with no entry is shown as the server sent it.
 */

import { getDictionary } from "./dictionaries";
import { htmlLang, type Locale } from "./config";

type Template = { pattern: RegExp; names: string[]; key: string };

const exact = new Map<string, string>();
const templates: Template[] = [];

for (const [key, english] of Object.entries(getDictionary("en"))) {
  if (!key.startsWith("msg.")) continue;
  const parts = english.split(/\{([A-Za-z_]\w*)\}/g);
  if (parts.length === 1) {
    exact.set(english, key);
    continue;
  }
  const source = parts
    .map((part, i) => (i % 2 ? "([\\s\\S]*?)" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  templates.push({ pattern: new RegExp(`^${source}$`), names: parts.filter((_, i) => i % 2), key });
}

// The most literal template wins: "{base}. Upgrade for more." must not swallow
// a sentence that has a closer match.
templates.sort((a, b) => b.pattern.source.length - a.pattern.source.length);

const ENGLISH_DATE =
  /^(?:\d{1,2} )?(?:January|February|March|April|May|June|July|August|September|October|November|December)(?: \d{1,2})?(?:,? \d{4})?$/;

/** A date the server already spelled in English, respelled for the reader. */
function localDate(value: string, locale: Locale): string {
  if (!ENGLISH_DATE.test(value)) return value;
  const hasYear = /\d{4}$/.test(value);
  const date = new Date(hasYear ? `${value} UTC` : `${value}, 2000 UTC`);
  return date.toLocaleDateString(htmlLang(locale), {
    month: "long",
    day: "numeric",
    year: hasYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

export function translateMessage(message: string, locale: Locale): string {
  if (locale === "en") return message;
  const dict = getDictionary(locale);
  const key = exact.get(message);
  if (key) return dict[key] ?? message;

  for (const template of templates) {
    const match = template.pattern.exec(message);
    if (!match) continue;
    const values = Object.fromEntries(
      template.names.map((name, i) => [name, translateMessage(localDate(match[i + 1]!, locale), locale)]),
    );
    return (dict[template.key] ?? message).replace(/\{([A-Za-z_]\w*)\}/g, (hole, name: string) => values[name] ?? hole);
  }
  return message;
}

/** For client components: the language is the one the server put on <html>. */
export function localize<T extends string | null | undefined>(message: T): T {
  if (!message || typeof document === "undefined") return message;
  return translateMessage(message, document.documentElement.lang.startsWith("fr") ? "fr" : "en") as T;
}
