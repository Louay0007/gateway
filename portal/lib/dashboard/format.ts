/**
 * Formatters for the dashboard UI.
 *
 * Money exists in two units in this system and they must not be mixed:
 *   - `*_cents` columns (plan price, included spend, hard cap) are INTEGERS
 *     of cents — see db/schema.ts;
 *   - `cost_*_usd` ledger columns are USD amounts exposed as numbers by
 *     /api/subscription — see lib/billing/service.ts.
 * These helpers keep that boundary explicit at every call site.
 */

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** Integer cents → "$19.00". */
export function centsUsd(cents: number): string {
  return usdFormatter.format(cents / 100);
}

/** USD number → "$0.36" (4 decimals under a dollar: ledger costs are tiny). */
export function usd(amount: number): string {
  if (amount > 0 && amount < 1) {
    return usdFormatter.format(amount).replace(/\.(\d)\b/, ".$10");
  }
  return usdFormatter.format(amount);
}

/** USD number, always 2+ decimals — rows where tiny values must stay exact. */
export function usdPrecise(amount: number): string {
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

/** 412300 → "412.3k" — token counts, requests, anything in the thousands. */
export function compact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

/** Tokens per second → "1.2k tok/s"-style unit helper. Unused units stay honest. */
export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const dayFormatterFr = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const dayTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

const dayTimeFormatterFr = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

/** "Sep 13" — chart axes, day buckets. */
export function shortDate(
  iso: string | null | undefined,
  locale: "en" | "fr" = "en",
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : (locale === "fr" ? dayFormatterFr : dayFormatter).format(d);
}

/**
 * "Sep 13, 14:02" — ledger rows.
 *
 * AN INVALID DATE MUST NOT TAKE THE PAGE DOWN. `Intl.DateTimeFormat.format`
 * throws `RangeError: Invalid time value` on a NaN date, and this is called
 * inside `.map()` over rows read from the database — so ONE bad value (a NULL
 * cast to the string "null", an empty string, a partially-written timestamp)
 * crashed the whole screen with a 500 instead of rendering the other rows.
 *
 * Found on `/admin/payments`: a row whose `submittedAt`/`verifiedAt` were both
 * absent produced `dateTime("")` and the page died. The correct behaviour for
 * a formatter is to degrade, not to fail: an em dash is honest ("no date"),
 * and the rest of the ledger still renders.
 */
export function dateTime(
  iso: string | null | undefined,
  locale: "en" | "fr" = "en",
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  // `format` throws on an invalid Date, so validate before calling it.
  return Number.isNaN(d.getTime())
    ? "—"
    : (locale === "fr" ? dayTimeFormatterFr : dayTimeFormatter).format(d);
}

/** "3m ago" / "2h ago" / "Oct 3" — last-used columns. */
export function relativeTime(
  iso: string | null,
  locale: "en" | "fr" = "en",
): string {
  if (!iso) return locale === "fr" ? "Jamais" : "Never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return locale === "fr" ? "Jamais" : "Never";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return locale === "fr" ? "à l’instant" : "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return locale === "fr" ? `il y a ${minutes} min` : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return locale === "fr" ? `il y a ${hours} h` : `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return locale === "fr" ? `il y a ${days} j` : `${days}d ago`;
  return shortDate(iso, locale);
}

/**
 * "Oct 1 → Oct 31" — a chart window label from two ISO bounds.
 *
 * Uses the WINDOW the server resolved, not the first/last point that
 * happened to arrive, so a quiet range still reads as the range the
 * customer selected rather than collapsing to nothing.
 */
export function rangeLabel(
  from?: string | null,
  to?: string | null,
  locale: "en" | "fr" = "en",
): string | null {
  if (!from || !to) return null;
  return `${shortDate(from, locale)} → ${shortDate(to, locale)}`;
}

/**
 * Avatar initials for a person, not an org.
 *
 * First letters of the first two name words ("Ada Lovelace" → "AL"), and
 * the email local part when there is no name yet ("zaino" → "ZA"). Never
 * blank: "?" beats an empty circle. One function so the header, the
 * sidebar, and the settings page cannot disagree on who you are.
 */
export function initialsFor(name?: string | null, email?: string | null): string {
  const fromName = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  if (fromName) return fromName.toUpperCase();
  const local = (email ?? "").split("@")[0] ?? "";
  const cleaned = local.replace(/[^a-zA-Z0-9]/g, "");
  if (cleaned.length >= 2) return cleaned.slice(0, 2).toUpperCase();
  if (cleaned.length === 1) return cleaned.toUpperCase();
  return "?";
}

/**
 * Display rate for client-side DT figures (spend, included
 * allowance), which are USD metered amounts with no dinar equivalent of
 * their own. Never for a PLAN PRICE: since 0037 the catalog carries both
 * prices and `formatPlanPrice` below reads them directly. ponytail: a
 * hardcoded rate is a display estimate, not a charge; replace with a
 * server-provided rate when spend is ever shown in DT to a customer who
 * can pay in DT.
 */
const TND_RATE = 3.1;

/** Integer USD cents → DT as a number (whole Dinars, for arithmetic/display). */
export function centsDtNumber(cents: number): number {
  return Math.round((cents / 100) * TND_RATE);
}

/** Integer USD cents → "50 DT" (Tunisian Dinars, no decimals for plan prices). */
export function centsDt(cents: number): string {
  return `${centsDtNumber(cents)} DT`;
}

/**
 * A plan price, from the catalog's own two numbers.
 *
 * `priceCents` is the USD ask and `priceTndMillimes` the exact dinar ask;
 * neither is derived from the other (0037), so this never converts. A
 * plan with no dinar price shows USD only — that is a USD-only plan, not
 * a missing value to guess at.
 */
export function usdPrice(cents: number): string {
  const dollars = cents / 100;
  return dollars % 1 === 0 ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

/** Exact dinar ask → "50 DT" / "89.500 DT" (millimes shown only when non-zero). */
export function tndPrice(millimes: number): string {
  const dinars = millimes / 1000;
  return Number.isInteger(dinars) ? `${dinars} DT` : `${dinars.toFixed(3)} DT`;
}

/**
 * Both prices, for a surface a customer may pay from either rail:
 * "$15 / 50 DT". One price per plan — 0044 retired the per-seat
 * multiplier, so there is no `seats` argument to forget to pass.
 */
export function formatPlanPrice(
  usdCents: number,
  tndMillimes: number | null | undefined,
): string {
  const usd = usdPrice(usdCents);
  const tnd = tndMillimes ? tndPrice(tndMillimes) : null;
  return tnd ? `${usd} / ${tnd}` : usd;
}

const tndFormatter = new Intl.NumberFormat("fr-TN", {
  style: "currency",
  currency: "TND",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** USD amount → TND string using the display rate. */
export function usdToTnd(usdAmount: number): string {
  return tndFormatter.format(usdAmount * TND_RATE);
}

/** Integer USD cents → TND string using the display rate. */
export function centsToTnd(cents: number): string {
  return tndFormatter.format((cents / 100) * TND_RATE);
}

/**
 * A credit note amount, in the currency it was actually recorded in.
 *
 * `credit_notes.amount_cents` is cents OF ITS OWN CURRENCY — a TND note is
 * dinars in cents, not dollars. The console used to render every note
 * through `usd()` and append the currency code, so a 50 DT refund printed
 * "$50.00 TND": wrong symbol, and a number that is off by the exchange
 * rate for anyone who read it as dinars. Converting through
 * `centsToTnd`/`usdToTnd` would be equally wrong in the other direction,
 * because those convert DOLLARS at the display rate. A note already in TND
 * needs no conversion at all.
 *
 * The sign is applied by the caller (refund vs credit), so this formats
 * the magnitude.
 */
export function formatCredit(cents: number, currency: string): string {
  const amount = Math.abs(cents) / 100;
  if (currency.toUpperCase() === "TND") return tndFormatter.format(amount);
  return usdFormatter.format(amount);
}
