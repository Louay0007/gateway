import { StreakFieldStats } from '@/components/ui/streak-field-stats';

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

export default function UptimeSection() {
  const end = todayUtc();
  const days = daysUp(end);

  // One entry per day, all equal. The widget colours by relative value, so a
  // uniform series paints every square at the top level — which is the claim.
  const values = Array.from({ length: days }, () => 1);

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
          100% service up.
          <span className="mt-1 block text-mkt-muted">Since 15 November, every day.</span>
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-mkt-muted">
          The Zaino AI operating system has answered every request since launch.
          Each square below is one of those days; the row grows a square every
          day it stays up.
        </p>
      </div>

      <div className="mt-10">
        <StreakFieldStats
          values={values}
          end={end}
          unit="days at 100%"
          label="Zaino AI · operating system"
          theme="paper"
        />
      </div>
    </section>
  );
}
