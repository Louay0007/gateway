import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import Logo from "@/assets/logo/logo";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { getLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/dictionaries";

/**
 * AuthShell — the single layout for every auth page.
 *
 * One centered card, nothing else: no marketing nav, no footer, no side
 * panel. Auth is a task, not a pitch — the visitor is here to sign in,
 * so the page gets out of the way. The canvas is fixed WHITE (not the
 * bg-background token) in both themes: auth pages are always the light,
 * calm surface, even when the signed-in app runs dark.
 *
 * Pro polish (ui-ux-pro-max rulebook):
 * - Entrance is the app's own `animate-hero-rise` (CSS, no JS): runs with
 *   JS disabled, `both` holds the end state, no empty-hero failure mode.
 * - Focus is never removed: the logo link keeps a visible ring.
 * - `aria-labelledby` names the region for screen readers.
 */
export async function AuthShell({
  title,
  subtitle,
  children,
  footer,
  className,
  titleId = "auth-title",
}: {
  title: string;
  /**
   * Optional: several states legitimately have nothing to add — a payment
   * already active, a subscription not found, a dev simulator that is
   * simply disabled. Forcing a filler sentence there is worse than saying
   * nothing. Also used by the payment pages (billing/confirm,
   * checkout), which share this shell rather than duplicating it.
   */
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  titleId?: string;
}) {
  // The shell owns the language switch because every auth page shares it and
  // none of them has the marketing navbar or the product sidebar. Reading the
  // locale here keeps the switch out of four call sites.
  const { locale } = await getLocale();
  const dict = getDictionary(locale);

  return (
    <main className="light-surface flex min-h-dvh items-center justify-center bg-background px-4 py-12">
      <div
        aria-labelledby={titleId}
        className={cn("animate-hero-rise w-full max-w-sm", className)}
      >
        {/* The logo and the language share a row rather than stacking.
            Stacked, the switch floated alone in the top-right with nothing
            under it — an orphan glyph the eye reads as a stray icon. On one
            row it is anchored to the brand: "this page, in your language".
            `min-h-9` keeps the row's height stable so the heading below does
            not shift between the two locales' button labels. */}
        <div className="mb-8 flex min-h-9 items-center justify-between gap-3">
          <Link
            href="/"
            aria-label={dict["auth.home"] ?? "Zaino AI home"}
            className="flex rounded-lg focus-visible:ring-2 focus-visible:ring-black/40 focus-visible:outline-none"
          >
            <Logo tone="light" />
          </Link>
          <LanguageSwitcher
            locale={locale}
            label={dict["lang.label"] ?? "Language"}
            labels={{ en: dict["lang.en"] ?? "English", fr: dict["lang.fr"] ?? "Français" }}
            align="end"
            // Opens rightward into the page margin rather than down over the
            // heading: the trigger sits at the top of a narrow column, so a
            // `bottom` popup lands on "Se connecter".
            side="right"
            className="text-muted-foreground"
          />
        </div>
        <h1
          id={titleId}
          className="text-center text-2xl font-semibold tracking-tight text-foreground"
        >
          {title}
        </h1>
        <div className="mt-2 text-center text-sm text-muted-foreground">{subtitle}</div>
        <div className="mt-8">{children}</div>
        {footer ? (
          <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>
        ) : null}
      </div>
    </main>
  );
}
