"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CaretDown, Check, Translate } from "@phosphor-icons/react";

import { setLocale } from "@/app/actions/locale";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * The language switcher, in the three shapes the product actually needs.
 *
 * WHY THREE VARIANTS AND NOT ONE. A control that must sit in a 32px app
 * header, in a marketing bar and inside a settings card cannot be one
 * component: the first needs an icon, the last needs a full-width row with
 * both names visible. What they share is the behaviour — one action, one
 * cookie, one revalidate — and that is what this file owns.
 *
 *   `menu`    an icon button that opens the two languages with a check on
 *             the current one. Chrome: app header, marketing bar, auth.
 *   `inline`  the same menu but rendered flat, no dropdown — for a toolbar
 *             where the surrounding row already carries the affordance.
 *   `field`   a full-width select, label above, both names spelled out.
 *             Settings only, where discovery matters more than density.
 *
 * WHY A DROPDOWN MENU AND NOT A `<select>`. A native select cannot show a
 * check mark, cannot be styled consistently across the three surfaces, and
 * on macOS renders in the OS's own chrome — which reads as a form control
 * inside what should be app chrome. The menu primitive is already used for
 * the account menu two slots away, so this matches its neighbours.
 *
 * NO "APPLY" BUTTON. The previous version required selecting a value and
 * pressing OK. A language is a single choice from two; committing on the
 * click is the whole interaction, and `useTransition` keeps the button
 * responsive while the server re-renders.
 */
export function LanguageSwitcher({
  locale,
  label,
  labels,
  variant = "menu",
  align = "end",
  side = "bottom",
  hideLabel = false,
  className,
}: {
  locale: Locale;
  /** The accessible name, already translated by the caller. */
  label: string;
  /** Translated display names, keyed by locale. */
  labels: Record<Locale, string>;
  variant?: "menu" | "inline" | "field";
  /** Keep the label for assistive tech but hide it visibly (the card header names the setting). */
  hideLabel?: boolean;
  align?: "start" | "end";
  /** Where the popup opens. `right` when the trigger sits at a column's top. */
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function choose(next: Locale) {
    if (next === locale) return;
    startTransition(async () => {
      // The action writes the cookie and revalidates the server tree, but a
      // client-side call does not itself re-render the current page — the
      // router has to be told. Without this the menu closes, the cookie
      // changes, and every visible string stays in the old language until
      // the next navigation, which reads as "the switch does not work".
      await setLocale(next);
      router.refresh();
    });
  }

  // ── Settings: a labelled select ────────────────────────────────────
  if (variant === "field") {
    return (
      <div className={cn("grid gap-1.5", className)}>
        <label
          htmlFor="language-select"
          className={cn(
            "text-sm font-medium text-foreground",
            hideLabel && "sr-only",
          )}
        >
          {label}
        </label>
        <div className="relative w-full max-w-xs">
          <select
            id="language-select"
            value={locale}
            disabled={pending}
            onChange={(e) => {
              const next = e.target.value;
              if (next === "en" || next === "fr") choose(next);
            }}
            className={cn(
              // Same box as Input: 32px, one border token, one focus ring.
              // The native select keeps its semantics and gets an appearance
              // reset so the two languages read in the product's type, not
              // the OS's.
              "h-8 w-full appearance-none rounded-lg border border-input bg-transparent py-1 pr-8 pl-2.5 text-sm text-foreground transition-colors outline-none",
              "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
              "dark:bg-input/30",
            )}
          >
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {labels[l]}
              </option>
            ))}
          </select>
          <CaretDown
            className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
      </div>
    );
  }

  // ── Chrome: an icon that opens the two languages ───────────────────
  const items = LOCALES.map((l) => (
    <DropdownMenuItem
      key={l}
      // `closeOnClick` default closes the popup; the re-render replaces it
      // anyway, and leaving it open during a pending transition looks stuck.
      onClick={() => choose(l)}
      className="justify-between gap-3"
      aria-current={l === locale ? "true" : undefined}
    >
      <span className={cn(l === locale && "font-medium")}>{labels[l]}</span>
      {l === locale ? (
        <Check className="size-3.5 shrink-0 text-foreground" aria-hidden />
      ) : (
        // Reserve the slot so the labels do not shift between rows.
        <span className="size-3.5 shrink-0" aria-hidden />
      )}
    </DropdownMenuItem>
  ));

  if (variant === "inline") {
    return (
      <div
        role="group"
        aria-label={label}
        className={cn("flex items-center gap-1", className)}
      >
        {LOCALES.map((l) => (
          <Button
            key={l}
            type="button"
            size="sm"
            variant={l === locale ? "secondary" : "ghost"}
            aria-pressed={l === locale}
            disabled={pending}
            onClick={() => choose(l)}
            className="h-7 px-2 text-xs font-medium"
          >
            {l.toUpperCase()}
          </Button>
        ))}
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${label}: ${labels[locale]}`}
            title={label}
            className={cn(
              // Icon + the current code, not the icon alone: a bare globe in
              // a quiet grey reads as stray chrome. The code says what the
              // control is before it is opened, which is the whole job of a
              // two-item picker.
              "h-8 gap-1.5 rounded-full px-2 text-xs font-medium text-muted-foreground hover:text-foreground",
              "aria-expanded:bg-accent aria-expanded:text-foreground",
              pending && "opacity-60",
              className,
            )}
          >
            <Translate className="size-4 shrink-0" aria-hidden />
            <span className="tabular-nums uppercase">{locale}</span>
          </Button>
        }
      />
      <DropdownMenuContent align={align} side={side} sideOffset={6} className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
        </DropdownMenuGroup>
        {items}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
