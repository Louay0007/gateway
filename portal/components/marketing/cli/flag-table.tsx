"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { Button } from "@/components/ui/button";
import { cliContentFor } from "@/lib/content/cli";
import { useLocale, useT } from "@/lib/i18n/client";

type Group = "Run" | "Model" | "State";
const GROUPS: Group[] = ["Run", "Model", "State"];
const GROUP_LABEL: Record<Group, string> = { Run: "cli.flags.group.run", Model: "cli.flags.group.model", State: "cli.flags.group.state" };

/**
 * The flag table, searchable.
 *
 * WHY. Twenty-four flags across three groups is the right amount of
 * information and the wrong amount to scan: a reader arrives knowing the word
 * "worktree" or "timeout" and should not have to read three columns to find
 * it. The filter matches the flag text *and* its description, so "retry"
 * finds `--retries` even though the flag is spelled without it.
 *
 * WHY IT IS NOT AN ANIMATED LIST. Rows that slide in on every keystroke make
 * typing feel laggy and hide the result count. The grid re-flows instantly and
 * the count is stated; motion here would be noise on top of a filter the user
 * is watching in real time.
 *
 * Empty state is explicit: a query that matches nothing says so and offers the
 * clear action, rather than showing a blank panel that looks broken.
 */
export function FlagTable() {
  const locale = useLocale();
  const t = useT();
  const { FLAGS } = cliContentFor(locale);
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GROUPS.map((group) => ({
      group,
      rows: FLAGS.filter(
        (f) =>
          f.group === group &&
          (!q ||
            f.flag.toLowerCase().includes(q) ||
            f.meaning.toLowerCase().includes(q)),
      ),
    })).filter((g) => g.rows.length > 0);
  }, [query]);

  const total = groups.reduce((n, g) => n + g.rows.length, 0);

  // A FILTER CHANGES THE PAGE'S HEIGHT, and every reveal below this section
  // cached its start position against the old layout. Left alone, a trigger
  // that was already passed can never fire, and the sections underneath stay
  // at the start value GSAP wrote — invisible. Refreshing after the rows have
  // re-rendered is what keeps the rest of the page reachable.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => window.cancelAnimationFrame(id);
  }, [query]);

  return (
    <div className="min-w-0">
      {/* The search sits above the table and stays put. It is the primary
          interaction of this section, not an optional utility. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 size-3.5 text-white/35" aria-hidden />
          <span className="sr-only">{t("cli.flags.filterLabel")}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("cli.flags.placeholder")}
            className="h-9 w-full min-w-0 rounded-lg border border-white/12 bg-white/[0.04] pl-9 pr-3 font-mono text-[12.5px] text-white placeholder:font-sans placeholder:text-white/35 transition-colors hover:border-white/20 focus:border-[var(--mkt-accent)] focus:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mkt-accent)]/30"
          />
        </label>
        <p aria-live="polite" className="text-[12px] tabular-nums text-white/40">
          {query.trim()
            ? t(total === 1 ? "cli.flags.countOne" : "cli.flags.countMany", { count: String(total) })
            : t("cli.flags.countMany", { count: String(FLAGS.length) })}
        </p>
      </div>

      {total === 0 ? (
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] px-5 py-10 text-center">
          <p className="text-[13.5px] text-white/70">
            {t("cli.flags.noMatch", { query: query.trim() })}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => setQuery("")}
            className="mt-3 border-white/15 bg-transparent text-white/80 hover:bg-white/[0.05] hover:text-white"
          >
            {t("cli.flags.clear")}
          </Button>
        </div>
      ) : (
        // COLUMNS FOLLOW THE RESULT COUNT. Three lanes are right for the full
        // catalogue; when a filter leaves one matching flag, three lanes
        // leaves two-thirds of the row as empty black. `auto-fit` collapses
        // the unused tracks and the surviving groups take the width.
        <div className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-6 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] lg:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
          {groups.map((g) => (
            <div key={g.group} data-cli-reveal>
              <h3 className="text-[11px] font-semibold tracking-[0.12em] text-white/45 uppercase">
                {t(GROUP_LABEL[g.group])}
              </h3>
              <dl className="mt-3 divide-y divide-white/[0.07] border-y border-white/[0.07]">
                {g.rows.map((flag) => (
                  <div key={flag.flag} className="py-2.5" data-cli-reveal-item>
                    <dt className="break-words font-mono text-[12px] text-white/90">
                      {flag.flag}
                    </dt>
                    <dd className="mt-1 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                      {flag.meaning}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
