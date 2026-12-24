"use client";

import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * Streak Field Stats
 *
 * A year of days as a field of small squares, with the streaks pulled out
 * beside it. Touch a day and a ripple spreads out from it through the field,
 * each square lifting a moment later than the one before; pick a streak and
 * its days light up in order, so you can see the run as a run.
 *
 * THE STYLES LIVE IN `app/globals.css` (`.sfs*`), not in a co-located
 * stylesheet. The source this came from imported `./global.css`, but this
 * project has ONE global stylesheet and no per-component CSS convention;
 * adding a second global import would fork the cascade. The class names are
 * namespaced so they cannot collide.
 *
 * THE THEME IS A SEPARATE AXIS FROM THE PAGE THEME. `paper` here means "the
 * snow canvas the landing sits on", and `night` is the dark plinth — both are
 * Zaino palettes, not this project's `light`/`dark` tokens, so the widget
 * reads correctly on the landing without the whole page needing to be dark.
 */

type Props = {
  /** One value per day, oldest first. */
  values: number[];
  /** The date of the last value. */
  end: Date;
  /** e.g. "km" */
  unit: string;
  /** e.g. "Days on the move" */
  label: string;
  theme?: "paper" | "night";
  motion?: "full" | "reduced";
  /** Short label for the series' start, e.g. "15 Nov". Shown under the figure. */
  since?: string;
  className?: string;
};

type Run = { from: number; to: number };

const DAY = 86400000;
const ROWS_EN = ["Mon", "", "Wed", "", "Fri", "", ""];
const ROWS_FR = ["Lun", "", "Mer", "", "Ven", "", ""];
const fmt = (d: Date, o: Intl.DateTimeFormatOptions, locale: "en" | "fr" = "en") =>
  d.toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { ...o, timeZone: "UTC" });

/**
 * "1 days awake" reads as a bug. Units here are phrases ("days awake"), so
 * singularising has to touch the head noun, not the tail — dropping a
 * trailing `s` leaves "day awake", which is right, but the naive version also
 * turns "requests" into "request" only when it is the last word.
 */
function singular(unit: string, n: number): string {
  if (n !== 1) return unit;
  const [head = "", ...rest] = unit.split(" ");
  const one = head.replace(/ies$/, "y").replace(/s$/, "");
  return [one, ...rest].join(" ");
}

function runs(values: number[]) {
  const out: Run[] = [];
  let start = -1;
  values.forEach((v, i) => {
    if (v > 0 && start < 0) start = i;
    if ((v <= 0 || i === values.length - 1) && start >= 0) {
      out.push({ from: start, to: v > 0 ? i : i - 1 });
      start = -1;
    }
  });
  return out;
}

export function StreakFieldStats({
  values,
  end,
  unit,
  label,
  theme = "paper",
  motion = "full",
  since,
  className = "",
}: Props) {
  const tr = useT();
  const locale = useLocale();
  const ROWS = locale === "fr" ? ROWS_FR : ROWS_EN;
  const n = values.length;
  const first = new Date(end.getTime() - (n - 1) * DAY);
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first offset of day 0
  const cols = Math.ceil((n + lead) / 7);
  const top = Math.max(...values);
  const level = (v: number) =>
    v <= 0 ? 0 : Math.min(4, Math.ceil((v / top) * 4));
  const cell = (i: number) => ({
    c: Math.floor((i + lead) / 7),
    r: (i + lead) % 7,
  });
  const date = (i: number) => new Date(first.getTime() + i * DAY);

  const stats = useMemo(() => {
    const all = runs(values);
    const longest = all.reduce(
      (a, b) => (b.to - b.from > a.to - a.from ? b : a),
      all[0] ?? { from: 0, to: -1 },
    );
    /*
     * THE LAST RUN IS THE CURRENT ONE, even when the field continues past it.
     *
     * Upstream required the run to touch the final index, which assumed the
     * series ends on today. A field that spans the whole year — launch on the
     * left, the rest of the year still empty — ends in white cells, so the
     * upstream rule reported "Not running" for a system that is up right now.
     * The trailing run is the one in progress by definition; a run followed by
     * empty days is still the most recent run, and the calendar shows where it
     * stops.
     */
    const last = all[all.length - 1];
    const current = last ?? { from: n, to: n - 1 };
    const total = values.reduce((a, b) => a + b, 0);
    const active = values.filter((v) => v > 0).length;
    return { longest, current, total, active };
  }, [values, n]);

  const field = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const [focus, setFocus] = useState(n - 1);
  const [tip, setTip] = useState<number | null>(null);
  const [wave, setWave] = useState<{ c: number; r: number; k: number } | null>(
    null,
  );
  const lastWave = useRef(0);

  // A new ripple from this day, but not more often than the last one can travel.
  const ripple = (i: number) => {
    const now = performance.now();
    if (now - lastWave.current < 220) return;
    lastWave.current = now;
    const { c, r } = cell(i);
    setWave((w) => ({ c, r, k: (w?.k ?? 0) + 1 }));
  };

  const show = (i: number) => {
    setTip(i);
    ripple(i);
  };

  const onKey = (e: KeyboardEvent, i: number) => {
    const to =
      e.key === "ArrowRight"
        ? i + 7
        : e.key === "ArrowLeft"
          ? i - 7
          : e.key === "ArrowDown"
            ? i + 1
            : e.key === "ArrowUp"
              ? i - 1
              : e.key === "Home"
                ? 0
                : e.key === "End"
                  ? n - 1
                  : null;
    if (to === null) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(n - 1, to));
    setFocus(j);
    cells.current[j]?.focus();
  };


  // Month labels over the column where each month's first day falls.
  const months: { c: number; t: string }[] = [];
  for (let i = 0; i < n; i++)
    if (date(i).getUTCDate() === 1)
      months.push({ c: cell(i).c, t: fmt(date(i), { month: "short" }, locale) });

  const t = tip !== null ? cell(tip) : null;

  return (
    <section
      className={`sfs sfs--${theme} ${className}`}
      data-motion={motion}
      // A long field needs the full card width, so the side panel and the
      // calendar stack instead of sitting in two columns. Decided from the
      // data rather than a media query: 30 columns is where the calendar
      // stops fitting beside the readouts at this card's max width.
      data-stack={cols > 30 ? "" : undefined}
      aria-label={label}
    >
      <div className="sfs__side">
        {/* One figure leads. Everything else is supporting metadata, set
            smaller — the upstream markup repeated the same count three times
            (headline, "N active days", and the streak card), which made the
            card read as noise rather than a claim. */}
        <div className="sfs__head">
          <p className="sfs__eyebrow">{label}</p>
          <p className="sfs__total">
            <span className="sfs__big">
              {Math.round(stats.total).toLocaleString("en-US")}
            </span>{" "}
            <span className="sfs__unit">{unit}</span>
          </p>
          <p className="sfs__sub">
            {tr("mkt.uptime.ofDays", { active: String(stats.active), total: String(n) })}
            {since ? ` · ${tr("mkt.uptime.since", { date: since })}` : null}
          </p>
        </div>
      </div>

      <div className="sfs__scroll">
        <div className="sfs__frame" style={{ "--cols": cols } as CSSProperties}>
          <div className="sfs__months" aria-hidden="true">
            {months.map((m) => (
              <span key={m.c} style={{ gridColumn: m.c + 1 }}>
                {m.t}
              </span>
            ))}
          </div>
          <div className="sfs__days" aria-hidden="true">
            {ROWS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div
            ref={field}
            className="sfs__field"
            role="grid"
            aria-label={tr("mkt.uptime.fieldAria", { label })}
            data-wave={wave ? (wave.k % 2 ? "a" : "b") : undefined}
            style={
              wave
                ? ({ "--oc": wave.c, "--or": wave.r } as CSSProperties)
                : undefined
            }
            onPointerLeave={() => setTip(null)}
          >
            {Array.from({ length: 7 }, (_, r) => (
              <div key={r} role="row" className="sfs__row">
                {Array.from({ length: cols }, (_, c) => {
                  const i = c * 7 + r - lead;
                  if (i < 0 || i >= n)
                    return (
                      <span
                        key={c}
                        role="gridcell"
                        className="sfs__gap"
                        style={{ gridColumn: c + 1, gridRow: r + 1 }}
                      />
                    );
                  // `i` is bounds-checked by the `i < 0 || i >= n` branch above,
                  // but `noUncheckedIndexedAccess` cannot see through it, so the
                  // value is read once here with the guarantee made explicit.
                  const v = values[i]!;
                  // Distance from the ripple's origin, normalised to 0..1.
                  // The stylesheet uses it as the animation delay and lift
                  // scale; CSS cannot compute a distance between two custom
                  // properties on different elements, so it is measured here.
                  const f = wave
                    ? Math.hypot(cell(i).c - wave.c, cell(i).r - wave.r) /
                      Math.hypot(Math.max(wave.c, cols - 1 - wave.c), 6)
                    : 0;
                  return (
                    <span
                      key={c}
                      role="gridcell"
                      style={{ gridColumn: c + 1, gridRow: r + 1 }}
                    >
                      <button
                        ref={(el) => void (cells.current[i] = el)}
                        type="button"
                        tabIndex={i === focus ? 0 : -1}
                        className="sfs__cell"
                        data-l={level(v)}
                        style={
                          {
                            "--c": c,
                            "--r": r,
                            "--f": Math.min(1, f).toFixed(3),
                          } as CSSProperties
                        }
                        aria-label={
                          v > 0
                            ? tr("mkt.uptime.dayAria", {
                                date: fmt(
                                  date(i),
                                  { weekday: "long", day: "numeric", month: "long" },
                                  locale,
                                ),
                                value: `${v} ${singular(unit, v)}`,
                              })
                            : tr("mkt.uptime.dayAriaRest", {
                                date: fmt(
                                  date(i),
                                  { weekday: "long", day: "numeric", month: "long" },
                                  locale,
                                ),
                              })
                        }
                        onPointerEnter={() => show(i)}
                        onFocus={() => {
                          setFocus(i);
                          show(i);
                        }}
                        onBlur={() => setTip(null)}
                        onKeyDown={(e) => onKey(e, i)}
                      />
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          {t && tip !== null && (
            <p
              className="sfs__tip"
              aria-hidden="true"
              data-edge={t.c < 6 ? "start" : t.c > cols - 7 ? "end" : undefined}
              style={{ "--tc": t.c, "--tr": t.r } as CSSProperties}
            >
              <strong>
                {values[tip]! > 0
                  ? `${values[tip]} ${singular(unit, values[tip]!)}`
                  : tr("mkt.uptime.restDay")}
              </strong>{" "}
              {fmt(
                date(tip),
                {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                },
                locale,
              )}
            </p>
          )}
          <p className="sfs__legend" aria-hidden="true">
            {tr("mkt.uptime.less")}{" "}
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className="sfs__cell sfs__cell--key" data-l={l} />
            ))}{" "}
            {tr("mkt.uptime.more")}
          </p>
        </div>
      </div>
    </section>
  );
}

export default StreakFieldStats;
