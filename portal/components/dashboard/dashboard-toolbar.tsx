import * as React from "react";
import { SearchIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";

/**
 * DashboardToolbar — the one filter row for the two list pages.
 *
 * Usage and Keys both open with the same job: narrow a server-filtered
 * list. Both used to stack loose `Select` triggers inside the PageHeader
 * `actions`, which made the page action cluster read as a filter bar and
 * let the controls grow past the header at tablet widths. The toolbar is a
 * separate, wrapping row under the header, and the header keeps one
 * primary action.
 */
export function DashboardToolbar({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dashboard-toolbar"
      role="group"
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * A labelled control inside the toolbar. The label is visible-but-quiet
 * (not a placeholder): every filter here is remembered in the URL, and a
 * value the user cannot re-read after reload is a filter they will not
 * trust.
 */
export function DashboardToolbarField({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 items-center gap-2", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/**
 * The name search used by `/dashboard/keys`.
 *
 * Built on `InputGroup` so the magnifier sits inside the bordered group
 * rather than as a sibling over a transparent input. The row direction is
 * overridden here on purpose: `InputGroup` defaults to `flex-col` for the
 * composer, and a search field is one line.
 */
export function DashboardToolbarSearch({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  return (
    <InputGroup className="h-8 w-full flex-row items-center rounded-lg sm:w-56">
      <InputGroupAddon
        align="start"
        className="shrink-0 pr-0 pb-0 pl-2.5"
      >
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </InputGroupAddon>
      <Input
        type="search"
        className={cn(
          "h-7 min-w-0 border-0 bg-transparent px-2 shadow-none focus-visible:ring-0",
          className,
        )}
        {...props}
      />
    </InputGroup>
  );
}
