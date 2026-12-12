/**
 * Formatting for the invoice: money, dates and LaTeX-safe text.
 *
 * Every function is pure and locale-independent on purpose. An invoice
 * number, a date or an amount rendered by the host's locale is a document
 * that changes with the machine that built it; these are fixed rules.
 *
 * The conventions are Tunisian: a space groups thousands, a comma is the
 * decimal separator, and the dinar carries three decimals (millimes).
 */

const TUNIS_OFFSET_MS = 60 * 60 * 1000; // UTC+1, no DST

/** `40000` → `40,000 DT` · `1234567` → `1 234,567 DT` */
export function formatMillimes(millimes: number): string {
  const value = Math.round(Number.isFinite(millimes) ? millimes : 0);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const dinars = Math.floor(abs / 1000);
  const mill = abs % 1000;
  const grouped = String(dinars).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped},${String(mill).padStart(3, '0')} DT`;
}

const MONTHS_FR = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
] as const;

/** `2026-12-12T10:00:00Z` → `12 décembre 2026`, on the Tunis calendar day. */
export function formatDateFr(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const raw = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(raw.getTime())) return '—';
  const t = new Date(raw.getTime() + TUNIS_OFFSET_MS);
  return `${t.getUTCDate()} ${MONTHS_FR[t.getUTCMonth()]} ${t.getUTCFullYear()}`;
}

/** `2026-12-12T10:00:00Z` → `2026-12-12`, on the Tunis calendar day. */
export function tunisDateIso(value: Date | string | null | undefined): string {
  if (!value) return '';
  const raw = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(raw.getTime())) return '';
  return new Date(raw.getTime() + TUNIS_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * `1900` bps → `19 %`.
 *
 * A space before the sign is the French typographic rule (and the deck
 * follows it), but a non-breaking space keeps it on one line in the table.
 */
export function formatVatRate(bps: number): string {
  const pct = bps / 100;
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace('.', ',');
  return `${text}\u00a0%`;
}

/** `1600` cents → `16,00 USD` */
export function formatUsdCents(cents: number): string {
  const v = Math.round(cents) / 100;
  return `${v.toFixed(2).replace('.', ',')} USD`;
}

/**
 * Escape arbitrary customer text for LaTeX.
 *
 * SINGLE PASS, DELIBERATELY. Replacing `\` first and then `{` would escape the
 * braces of the `\textbackslash{}` it just inserted, which is how "escape
 * once" turns into a broken document. One regex, one map.
 *
 * NON-LATIN TEXT IS REPLACED, not silently dropped: the engine is XeTeX but
 * the font stack is Latin-only (helvet), so an Arabic name would render as
 * nothing at all. `?` is ugly, and a missing name is worse; a proper Arabic
 * invoice needs an RTL font and bidi, which is a future change, not this one.
 */
const LATEX_MAP: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  $: '\\$',
  '&': '\\&',
  '#': '\\#',
  '^': '\\textasciicircum{}',
  _: '\\_',
  '~': '\\textasciitilde{}',
  '%': '\\%',
};

export function escapeLatex(input: string): string {
  const cleaned = String(input ?? '')
    // Control characters (including newlines) cannot appear in a cell.
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Latin letters, digits, common punctuation and Latin-1 symbols survive;
    // anything outside (Arabic, CJK, emoji) becomes `?` rather than a blank.
    .replace(/[^\u0020-\u024F\u2013\u2014\u2018\u2019\u201c\u201d\u2026]/gu, '?');
  return cleaned.replace(/[\\{}$&#^_~%]/g, (c) => LATEX_MAP[c]!);
}
