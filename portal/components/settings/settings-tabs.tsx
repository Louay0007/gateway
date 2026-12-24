"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bell, Brain, UserCircle, Warning } from "@phosphor-icons/react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/lib/i18n/client";

/**
 * The section nav, and the only client-side piece of the settings page.
 *
 * `?tab=` is the source of truth: every panel here is a link target from
 * somewhere else, so the URL follows the click (`replace`, not `push`: tab
 * clicks should not be Back presses) and a refresh lands on the same tab.
 *
 * ONE ROW UNDERLINED on narrow screens, A SIDE LIST from `lg`, where there is
 * room for it beside the app sidebar.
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
  ["profile", "dash.settings.tabProfile", UserCircle],
  ["ai", "dash.settings.tabAi", Brain],
  ["notifications", "dash.settings.tabNotifications", Bell],
  ["danger", "dash.settings.tabDanger", Warning],
] as const;

type Panel = { value: string; keepMounted?: boolean };

const WIDE = "(min-width: 1024px)";

/** Arrow-key direction has to match what CSS is drawing. */
function useWide() {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

export function SettingsTabs({
  tab,
  children,
}: {
  tab: string;
  children: React.ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const wide = useWide();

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
    <Tabs
      value={value}
      onValueChange={(next) => change(String(next))}
      orientation={wide ? "vertical" : "horizontal"}
      className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-10"
    >
      {/* Named, not decorative: an unnamed `role="tablist"` is announced as
          just "tab list". The height override needs the same variant prefix as
          the primitive's, or `h-8` wins and the column is clipped. */}
      <TabsList
        aria-label={t("dash.settings.sectionsAria")}
        variant="line"
        className="w-full justify-between gap-1 border-b border-border p-0 pb-1 group-data-[orientation=horizontal]/tabs:h-auto sm:justify-start sm:gap-4 lg:sticky lg:top-20 lg:h-auto lg:flex-col lg:gap-1 lg:border-b-0 lg:pb-0"
      >
        {TABS.map(([key, labelKey, Icon]) => (
          <TabsTrigger
            key={key}
            value={key}
            className="h-9 flex-none gap-2 px-2 lg:w-full lg:justify-start lg:rounded-lg lg:px-3 lg:after:hidden lg:hover:bg-muted/60 lg:group-data-[variant=line]/tabs-list:data-active:bg-muted dark:lg:group-data-[variant=line]/tabs-list:data-active:bg-muted"
          >
            <Icon className="hidden size-4 sm:block" aria-hidden />
            {t(labelKey)}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="min-w-0">
        {React.Children.map(children, (child) => {
          if (!React.isValidElement<Panel>(child)) return child;
          return seen.has(child.props.value)
            ? React.cloneElement(child, { keepMounted: true })
            : child;
        })}
      </div>
    </Tabs>
  );
}
