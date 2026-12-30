import React, { useMemo, useRef, useState } from 'react';

/* Same single source of truth as the portal: the day Zaino AI went live.
   The day count, headline and field all derive from it, so they cannot drift. */
const LAUNCHED = Date.UTC(2026, 10, 15); // 15 Nov 2026
const YEAR = 364;
const DAY = 86400000;

function todayUtc(now = Date.now()) {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function daysUp(end) {
  return Math.floor((end.getTime() - LAUNCHED) / DAY) + 1;
}

const fmt = (d, opts) => d.toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });

const UNIT = 'days at 100%';

function singular(unit, n) {
  if (n !== 1) return unit;
  const [head = '', ...rest] = unit.split(' ');
  return [head.replace(/ies$/, 'y').replace(/s$/, ''), ...rest].join(' ');
}

export default function App() {
  const days = useMemo(() => Math.max(0, Math.min(YEAR, daysUp(todayUtc()))), []);
  const values = useMemo(() => Array.from({ length: YEAR }, (_, i) => (i < days ? 1 : 0)), [days]);
  const end = useMemo(() => new Date(LAUNCHED + (YEAR - 1) * DAY), []);
  const first = useMemo(() => new Date(end.getTime() - (YEAR - 1) * DAY), [end]);

  const n = values.length;
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first offset of day 0
  const cols = Math.ceil((n + lead) / 7);
  const top = Math.max(...values);
  const level = (v) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / top) * 4)));
  const cell = (i) => ({ c: Math.floor((i + lead) / 7), r: (i + lead) % 7 });
  const date = (i) => new Date(first.getTime() + i * DAY);

  const active = values.filter((v) => v > 0).length;
  const total = values.reduce((a, b) => a + b, 0);
  const since = fmt(new Date(LAUNCHED), { day: 'numeric', month: 'short' });

  const field = useRef(null);
  const cells = useRef([]);
  const [focus, setFocus] = useState(n - 1);
  const [tip, setTip] = useState(null);
  const [wave, setWave] = useState(null);
  const lastWave = useRef(0);

  const ripple = (i) => {
    const now = performance.now();
    if (now - lastWave.current < 220) return;
    lastWave.current = now;
    const { c, r } = cell(i);
    setWave((w) => ({ c, r, k: (w?.k ?? 0) + 1 }));
  };

  const show = (i) => {
    setTip(i);
    ripple(i);
  };

  const onKey = (e, i) => {
    const to =
      e.key === 'ArrowRight' ? i + 7
      : e.key === 'ArrowLeft' ? i - 7
      : e.key === 'ArrowDown' ? i + 1
      : e.key === 'ArrowUp' ? i - 1
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : null;
    if (to === null) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(n - 1, to));
    setFocus(j);
    cells.current[j]?.focus();
  };

  const months = [];
  for (let i = 0; i < n; i++) {
    if (date(i).getUTCDate() === 1) months.push({ c: cell(i).c, t: fmt(date(i), { month: 'short' }) });
  }

  const t = tip !== null ? cell(tip) : null;
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <section className="uptime-section" aria-labelledby="uptime-heading">
      <div className="uptime-inner">
        <header className="uptime-head">
          <h2 id="uptime-heading">
            100% service up.
            <span>Every day since launch.</span>
          </h2>
          <p className="uptime-body">
            One square per day of uptime — {days} so far, none missed.
          </p>
        </header>

        <div className="sfs" data-stack="" data-motion={reduced ? 'reduced' : 'full'} aria-label="Zaino AI · uptime">
          <div className="sfs__side">
            <div className="sfs__head">
              <p className="sfs__eyebrow">Zaino AI · uptime</p>
              <p className="sfs__total">
                <span className="sfs__big">{total.toLocaleString('en-US')}</span>{' '}
                <span className="sfs__unit">{UNIT}</span>
              </p>
              <p className="sfs__sub">
                {active} of {n} days · since {since}
              </p>
            </div>
          </div>

          <div className="sfs__scroll">
            <div className="sfs__frame" style={{ '--cols': cols }}>
              <div className="sfs__months" aria-hidden="true">
                {months.map((m) => (
                  <span key={m.c} style={{ gridColumn: m.c + 1 }}>{m.t}</span>
                ))}
              </div>
              <div className="sfs__days" aria-hidden="true">
                {['Mon', '', 'Wed', '', 'Fri', '', ''].map((d, i) => (
                  <span key={i}>{d}</span>
                ))}
              </div>
              <div
                ref={field}
                className="sfs__field"
                role="grid"
                aria-label="Zaino AI uptime, one square per day"
                data-wave={wave ? (wave.k % 2 ? 'a' : 'b') : undefined}
                style={wave ? { '--oc': wave.c, '--or': wave.r } : undefined}
                onPointerLeave={() => setTip(null)}
              >
                {Array.from({ length: 7 }, (_, r) => (
                  <div key={r} role="row" className="sfs__row">
                    {Array.from({ length: cols }, (_, c) => {
                      const i = c * 7 + r - lead;
                      if (i < 0 || i >= n) {
                        return (
                          <span key={c} role="gridcell" className="sfs__gap"
                            style={{ gridColumn: c + 1, gridRow: r + 1 }} />
                        );
                      }
                      const v = values[i];
                      const f = wave
                        ? Math.hypot(cell(i).c - wave.c, cell(i).r - wave.r) /
                          Math.hypot(Math.max(wave.c, cols - 1 - wave.c), 6)
                        : 0;
                      return (
                        <span key={c} role="gridcell"
                          style={{ gridColumn: c + 1, gridRow: r + 1 }}>
                          <button
                            ref={(el) => void (cells.current[i] = el)}
                            type="button"
                            tabIndex={i === focus ? 0 : -1}
                            className="sfs__cell"
                            data-l={level(v)}
                            style={{ '--c': c, '--r': r, '--f': Math.min(1, f).toFixed(3) }}
                            aria-label={
                              v > 0
                                ? `${fmt(date(i), { weekday: 'long', day: 'numeric', month: 'long' })}: ${v} ${singular(UNIT, v)}`
                                : `${fmt(date(i), { weekday: 'long', day: 'numeric', month: 'long' })}: rest day`
                            }
                            onPointerEnter={() => show(i)}
                            onFocus={() => { setFocus(i); show(i); }}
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
                <p className="sfs__tip" aria-hidden="true"
                  data-edge={t.c < 6 ? 'start' : t.c > cols - 7 ? 'end' : undefined}
                  style={{ '--tc': t.c, '--tr': t.r }}>
                  <strong>
                    {values[tip] > 0 ? `${values[tip]} ${singular(UNIT, values[tip])}` : 'Rest day'}
                  </strong>{' '}
                  {fmt(date(tip), { weekday: 'short', day: 'numeric', month: 'short' })}
                </p>
              )}
              <p className="sfs__legend" aria-hidden="true">
                Less{' '}
                {[0, 1, 2, 3, 4].map((l) => (
                  <span key={l} className="sfs__cell sfs__cell--key" data-l={l} />
                ))} More
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
