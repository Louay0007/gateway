"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bell, Brain, UserCircle, Warning } from "@phosphor-icons/react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * The tab strip, and the only client-side piece of the settings page.
 *
 * Two things the old markup got wrong, both of which look like layout bugs
 * and are not:
 *
 *   1. `defaultValue` only. Clicking a tab changed the panel and nothing
 *      else, so the address bar still said `?tab=plan` — refresh threw you
 *      back, and "copy this link" copied the wrong tab. `?tab=` is a
 *      documented entry point (the 402 in chat, the header key button), so
 *      the URL has to follow the click, not just lead it. `replace`, not
 *      `push`: tab clicks should not be Back presses.
 *
 *   2. The strip wraps rather than scrolling. With seven triggers at 375px
 *      each got ~46px and every label past "Plan" was clipped mid-word with
 *      no scrollbar to say so. It is four tabs now, but the wrap rule stays
 *      because the failure mode was invisible and the fix costs nothing.
 *
 * AN ICON BESIDE EACH LABEL, hidden from assistive tech. Four labels of one
 * or two words are easy to skim past — "Profile / AI / Notifications /
 * Danger" reads as one undifferentiated row at 13px. The glyph is the thing
 * the eye catches on a revisit, and `aria-hidden` keeps the announcement at
 * exactly the word, which is what a screen reader should say.
 */
/**
 * Four tabs, not seven.
 *
 * The retired four — Plan, Usage, API keys, Billing — each rendered a
 * component that also has its own sidebar page, i.e. the same screen at two
 * URLs. They are now links in the sidebar, and an old deep link to them is
 * forwarded rather than rendered (see MOVED_TO_PAGE in settings-panel.tsx).
 *
 * Keeping them as disabled tabs would have been the worst option: a control
 * that looks clickable and explains its own absence.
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
        variant="line"
        aria-label="Settings sections"
        // `group-data-[orientation=horizontal]:h-auto`, not plain `h-auto`:
        // the variant compiles two levels deep and outranks a bare height
        // utility, so the list stayed `h-8` and the wrapped second row of
        // tabs rendered outside its own background.
        //
        // A GRID ON A PHONE, not a wrapping flex row. With four labelled
        // tabs at 375px, `flex-wrap` produced three on the first line and
        // "Danger" alone on the second — a strip that looks like a bug and
        // costs 44px of the first screen. Two columns of two is symmetrical
        // and every label stays inside its own cell.
        className="mb-4 grid w-full grid-cols-2 gap-1 rounded-none border-b border-border p-0 group-data-[orientation=horizontal]/tabs:h-auto sm:mb-5 sm:grid-cols-4"
      >
        {TABS.map(([key, label, Icon]) => (
          <TabsTrigger
            key={key}
            value={key}
            className="h-9 gap-1.5 rounded-none px-2 text-[13px] sm:text-sm"
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement<Panel> (child)) return child;
        return seen.has(child.props.value) ? React.cloneElement(child, { keepMounted: true }) : child;
      })}
    </Tabs>
  );
}

