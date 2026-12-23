"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bell, Brain, UserCircle, Warning } from "@phosphor-icons/react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * The tab strip, and the only client-side piece of the settings page.
 *
 * `?tab=` is the source of truth: every panel here is a link target from
 * somewhere else, so the URL follows the click (`replace`, not `push`: tab
 * clicks should not be Back presses) and a refresh lands on the same tab.
 *
 * A GRID ON A PHONE, not a wrapping flex row. With four labelled tabs at
 * 375px, `flex-wrap` produced three on the first line and "Danger" alone on
 * the second. Two columns of two is symmetrical and every label stays inside
 * its own cell; from `sm` up the four sit in one segmented row.
 *
 * AN ICON BESIDE EACH LABEL, hidden from assistive tech. Four labels of one
 * or two words are easy to skim past — the glyph is the thing the eye
 * catches on a revisit, and `aria-hidden` keeps the announcement at exactly
 * the word, which is what a screen reader should say.
 */
/**
 * Four tabs, not seven.
 *
 * The retired four — Plan, Usage, API keys, Billing — each rendered a
 * component that also has its own sidebar page, i.e. the same screen at two
 * URLs. They are now links in the sidebar, and an old deep link to them is
 * forwarded rather than rendered (see MOVED_TO_PAGE in settings-panel.tsx).
 */
const TABS = [
  ["profile", "Profile", UserCircle],
  ["ai", "AI", Brain],
  ["notifications", "Notifications", Bell],
  ["danger", "Danger", Warning],
] as const;

type Panel = { value: string; keepMounted?: boolean };

export function SettingsTabs({
  tab,
  children,
}: {
  tab: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // Seeded from the URL, then owned locally so a click paints immediately
  // instead of waiting for the server render that `replace` triggers.
  const [value, setValue] = React.useState(tab);
  React.useEffect(() => setValue(tab), [tab]);

  // Panels unmount on switch unless `keepMounted` is set, which threw away
  // half-typed input (a name, a memory, a system prompt) the moment you
  // glanced at another tab. Keep every panel you have VISITED mounted —
  // not all four up front, which would fire four API reads on load for
  // three screens nobody asked for.
  const [seen, setSeen] = React.useState<ReadonlySet<string>>(() => new Set([tab]));
  React.useEffect(() => setSeen((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab))), [tab]);

  function change(next: string) {
    setValue(next);
    setSeen((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
    const query = new URLSearchParams(params.toString());
    query.set("tab", next);
    router.replace(`${pathname}?${query}`, { scroll: false });
  }

  return (
    <Tabs value={value} onValueChange={(next) => change(String(next))}>
      {/* Named, not decorative: the page can hold another tab strip (billing
          and usage both render their own), and an unnamed `role="tablist"`
          left a screen reader announcing two indistinguishable lists. */}
      <TabsList
        aria-label="Settings sections"
        // `group-data-[orientation=horizontal]:h-auto`, not plain `h-auto`:
        // the list variant compiles two levels deep and outranks a bare
        // height utility, so the list stayed `h-8` and the second row of
        // tabs rendered outside its own background.
        className="mb-5 grid h-auto w-full min-w-0 grid-cols-2 gap-1 self-stretch rounded-xl border border-border bg-muted/50 p-1 group-data-[orientation=horizontal]/tabs:h-auto sm:grid-cols-4"
      >
        {TABS.map(([key, label, Icon]) => (
          <TabsTrigger
            key={key}
            value={key}
            className="h-9 gap-2 rounded-lg px-2.5 text-[13px] font-medium data-active:shadow-sm sm:text-sm"
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement<Panel>(child)) return child;
        return seen.has(child.props.value) ? React.cloneElement(child, { keepMounted: true }) : child;
      })}
    </Tabs>
  );
}
