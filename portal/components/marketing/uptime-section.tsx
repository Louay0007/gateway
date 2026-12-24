import { StreakFieldStats } from '@/components/ui/streak-field-stats';
import { getT } from '@/lib/i18n/server';

/**
 * Uptime, as a field of days.
 *
 * EVERY NUMBER HERE IS DERIVED FROM ONE CONSTANT. `LAUNCHED` is the day the
 * Zaino AI operating system went live; the day count, the headline, the field
 * length and the streak all follow from it, so they cannot drift apart the way
 * a hand-written "N days" does.
 *
 * THE RANGE GROWS BY ITSELF. "15 November until today" is computed at request
 * time, not typed: today the field runs 15 Nov → 6 Dec and reads 22 days; the
 * page is already dynamic, so the 8th adds a square and a day without anyone
 * touching this file. That is the whole point of the section — it should never
 * need an editor to stay true.
 *
 * THE FIELD IS ONE SQUARE PER DAY AT FULL STRENGTH, and every square is
 * active, because that is exactly the claim: 100% service up, no gaps. An
 * artificial activity profile was tried first and rejected — it invented
 * request volumes we do not publish, and its dips contradicted the "100% up"
 * figure right beside them.
 */

/** The day the Zaino AI operating system went live (UTC). */
const LAUNCHED = Date.UTC(2026, 10, 15); // 15 Nov 2026

const DAY_MS = 86_400_000;

/** Midnight today, in UTC, so the count does not shift with the reader's zone. */
function todayUtc(now = Date.now()): Date {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Days served, inclusive of launch day and of today. */
function daysUp(end: Date): number {
  return Math.floor((end.getTime() - LAUNCHED) / DAY_MS) + 1;
}

/** "15 Nov" — derived from LAUNCHED so copy and data cannot disagree. */
function fmtLaunched(locale: "en" | "fr"): string {
  return new Date(LAUNCHED).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export default async function UptimeSection() {
  const { t, locale } = await getT();
  /*
   * THE FIELD READS LEFT TO RIGHT FROM LAUNCH.
   *
   * Day one is the first square on the left and the run fills rightward as
   * the year goes on, the way a calendar is read. The blue block therefore
   * grows from the left edge — 22 squares today — and everything past today
   * stays white.
   *
   * `end` IS THE DATE OF THE LAST SQUARE, NOT OF TODAY. The widget derives
   * its first date as `end − (length − 1) days`, so handing it today would
   * shift every label earlier by the length of the field (that is what made
   * the streak read "17 Nov – 8 Dec"). The series spans a year from launch,
   * so the last square is launch + 363 days.
   */
  const YEAR = 364;
  const days = daysUp(todayUtc());

  const lastSquare = new Date(LAUNCHED + (YEAR - 1) * DAY_MS);
  const values = Array.from({ length: YEAR }, (_, i) => (i < days ? 1 : 0));

  return (
    <section
      aria-labelledby="uptime-heading"
      className="relative mx-auto max-w-[78rem] px-4 py-16 sm:px-6 lg:px-36"
    >
      <div className="max-w-[56ch]">
        <h2
          id="uptime-heading"
          className="font-sans text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-mkt-ink sm:text-4xl"
        >
          {t("mkt.uptime.title")}
          <span className="mt-1 block text-mkt-muted">{t("mkt.uptime.titleMuted")}</span>
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-mkt-muted">
          {t("mkt.uptime.body", { days: String(days) })}
        </p>
      </div>

      <div className="mt-10">
        <StreakFieldStats
          values={values}
          end={lastSquare}
          unit={t("mkt.uptime.unit")}
          label={t("mkt.uptime.label")}
          since={fmtLaunched(locale)}
          theme="paper"
        />
      </div>
    </section>
  );
}
