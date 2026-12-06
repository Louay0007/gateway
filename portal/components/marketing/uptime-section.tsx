import { StreakFieldStats } from '@/components/ui/streak-field-stats';

/**
 * Uptime, as a field of days.
 *
 * EVERY NUMBER HERE IS DERIVED FROM ONE CONSTANT. `AWAKENED` is the day the
 * operating system came online; the day count, the headline and the length of
 * the field all follow from it, so they cannot drift apart the way a
 * hand-written "N days" does.
 *
 * THE FIELD IS ONE SQUARE PER DAY, and every square is active, because that is
 * exactly the claim: it has not missed a day. An artificial activity profile
 * was tried first and rejected — it invented request volumes we do not
 * publish, and its dips contradicted the "no maintenance windows" line right
 * beside them. A flat field with zero gaps is the honest shape of "awake
 * since 15 November", and the widget's own readout then says what the graph
 * shows: one unbroken run.
 */

/** The day the Zaino AI operating system was switched on (UTC). */
const AWAKENED = Date.UTC(2025, 10, 15); // 15 Nov 2025

const DAY_MS = 86_400_000;

/** Whole days since it came online, counted in UTC so the figure is stable. */
function daysUp(now = Date.now()): number {
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.floor((today - AWAKENED) / DAY_MS) + 1; // day one counts
}

export default function UptimeSection() {
  const days = daysUp();

  // One value per day, all equal: the widget colours by relative value, so a
  // uniform series paints every square at the top level — which is the point.
  // The current UTC day is the last entry, so the axis ends today rather than
  // yesterday.
  const end = (() => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  })();

  const values = Array.from({ length: days }, () => 1);

  return (
    <section
      aria-labelledby="uptime-heading"
      className="relative mx-auto max-w-[78rem] px-4 py-16 sm:px-6 lg:px-36"
    >
      <div className="max-w-[46ch]">
        <h2
          id="uptime-heading"
          className="font-sans text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-mkt-ink sm:text-4xl"
        >
          Awake since 15 November.
          <span className="mt-1 block text-mkt-muted">Every day since, no gaps.</span>
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-mkt-muted">
          The Zaino AI operating system has answered every day since it was
          switched on. Each square below is one of those days.
        </p>
      </div>

      <div className="mt-10">
        <StreakFieldStats
          values={values}
          end={end}
          unit="days awake"
          label={`Zaino AI · ${days} days, unbroken`}
          theme="paper"
        />
      </div>
    </section>
  );
}
