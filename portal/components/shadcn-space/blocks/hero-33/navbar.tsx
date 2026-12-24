"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import Logo from "@/assets/logo/logo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { MaintenanceBanner } from "@/components/marketing/maintenance-banner";
import { Banner } from "@/components/ui/banner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ChevronRight, Equal, X } from "lucide-react";
import { NAV_GROUPS } from "@/lib/marketing/nav";
import { useT } from "@/lib/i18n/client";
import { useLocale } from "@/lib/i18n/client";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";

/**
 * The marketing header.
 *
 * MODELLED ON THE ANTIGRAVITY HEADER, in behaviour rather than in pixels:
 * a short row of broad sections, each a hover trigger; the panel drops BELOW
 * the bar, aligned to the header, and is a page-sized surface that groups a
 * whole section rather than a narrow dropdown hanging off one word. A pitch
 * column sits beside the links so the panel answers "what is this" while it
 * lists "where can I go".
 *
 * WHAT WAS REMOVED AND WHY. The previous bar carried three flat links and a
 * button, and it painted itself with inline styles from a `useEffect` that
 * also ran a 40-iteration, 50 ms polling loop and re-applied the same colours
 * on every scroll and resize — for a value that never depended on scroll
 * position. Eleven destinations had no home in the row, so they only existed
 * in the footer. This replaces all of that with:
 *
 *   - `NAV_GROUPS` (lib/marketing/nav.ts) as the ONE list, so the desktop
 *     panel and the mobile sheet cannot drift, and a test can assert every
 *     href resolves;
 *   - one static class string per tone instead of imperative colour writes;
 *   - a `data-active` attribute for the current section, which the old code
 *     accepted as a prop and then never read.
 *
 * THE PANEL IS CSS-DRIVEN, NOT A MENU PRIMITIVE. Base UI ships a NavigationMenu,
 * and this deliberately does not use it: that primitive owns focus roving and a
 * shared viewport, which is right for an app chrome and wrong for a marketing
 * bar whose panel is a static block of links. A native button with aria-expanded plus
 * `onMouseEnter`/`onFocus` and a click-outside is ~30 lines, has no portal, and
 * cannot trap the focus of a visitor who is only reading.
 */

/** A small delay so the panel does not flash while the pointer crosses the row. */
const OPEN_DELAY = 80;
const CLOSE_DELAY = 160;

const Navbar = ({
  active,
  tone,
  banner,
  signedIn = false,
  name = null,
  image = null,
  initials = null,
}: {
  tone?: "dark" | "light";
  active?: string;
  banner?: string;
  signedIn?: boolean;
  name?: string | null;
  image?: string | null;
  initials?: string | null;
}) => {
  const t = useT();
  const locale = useLocale();
  const isLanding = tone === "light";
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // A click outside the header closes the panel; Escape does too. Both are
  // cleared on unmount so a navigation cannot leave a timer to fire on the
  // next page.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      const inHeader = (target as HTMLElement)?.closest?.("[data-nav-root]");
      if (inHeader) return;
      setOpenGroup(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenGroup(null);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      if (openTimer.current) clearTimeout(openTimer.current);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  function scheduleOpen(label: string) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (openTimer.current) clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => setOpenGroup(label), OPEN_DELAY);
  }

  function scheduleClose() {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpenGroup(null), CLOSE_DELAY);
  }

  // Which section owns the current page. `/docs` is in Product, so the
  // substring test is by href, and an exact match wins over a prefix.
  const activeGroup =
    NAV_GROUPS.find((g) => g.links.some((l) => l.href === `/${active?.toLowerCase()}`))?.label ??
    NAV_GROUPS.find((g) =>
      active
        ? g.links.some((l) => l.href === `/${active.toLowerCase().replace(/\s+/g, "-")}`)
        : false,
    )?.label ??
    null;

  const current = openGroup ? NAV_GROUPS.find((g) => g.label === openGroup) ?? null : null;

  return (
    <nav
      data-nav-root=""
      data-tone={isLanding ? "light" : "dark"}
      className={cn(
        "fixed inset-x-0 top-0 z-50 w-full transition-[background-color,border-color] duration-300",
        // Two treatments, as static classes now. The landing sits on the cream
        // hero plate and must not cut it with a black bar; every other page is
        // black glass, which is the product's own chrome.
        isLanding
          ? "border-b border-[#14242f]/10 bg-[#fff5e8]/86 backdrop-blur-xl"
          : "border-b border-white/8 bg-black/85 backdrop-blur-xl",
      )}
    >
      {isLanding ? (
        <Banner
          id="zaino-cli"
          variant="rainbow"
          height="2.75rem"
          rainbowColors={[
            "transparent",
            "rgba(26, 168, 203, 0.55)",
            "rgba(103, 216, 236, 0.72)",
            "rgba(16, 136, 172, 0.46)",
            "transparent",
          ]}
          className="border-b border-[#14242f]/10 bg-[#fff5e8] text-[#14242f]"
          xColor="#14242f"
        >
          <Link href="/download" className="underline-offset-4 hover:underline">
            {t("mkt.nav.banner")}
          </Link>
        </Banner>
      ) : null}

      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 lg:px-8 xl:px-16">
        <div className="flex items-center gap-4 lg:gap-8">
          <Link href="/" className="shrink-0">
            <span className="flex items-center gap-2.5">
              <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black ring-1 ring-white/12 ring-inset">
                <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/22" />
                <img
                  src="/logo/zaino-curved-z-white.png"
                  alt={t("mkt.nav.logoAlt")}
                  width={28}
                  height={28}
                  className="relative size-7 object-contain"
                />
              </span>
              <span
                className={cn(
                  "text-lg font-semibold tracking-tight",
                  isLanding ? "text-[#14242f]" : "text-white",
                )}
              >
                Zaino AI
              </span>
            </span>
          </Link>

          <Separator
            orientation="vertical"
            className={cn("my-auto hidden h-6 lg:block", isLanding ? "bg-[#14242f]/20" : "bg-white/20")}
          />

          {/* THE TRIGGER ROW. A native button (not a link) because it opens a
              panel; the sheet below carries the same groups for a phone. */}
          <div className="hidden items-center gap-1 lg:flex">
            {NAV_GROUPS.map((group) => {
              const isOpen = openGroup === group.label;
              const isCurrent = activeGroup === group.label;
              return (
                <div
                  key={group.label}
                  className="relative"
                  onMouseEnter={() => scheduleOpen(group.label)}
                  onMouseLeave={scheduleClose}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    aria-expanded={isOpen}
                    aria-current={isCurrent ? "true" : undefined}
                    data-active={isCurrent ? "" : undefined}
                    onClick={() => setOpenGroup(isOpen ? null : group.label)}
                    onFocus={() => setOpenGroup(group.label)}
                    className={cn(
                      "h-9 gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition-colors",
                      isLanding
                        ? "text-[#14242f]/70 hover:bg-[#14242f]/6 hover:text-[#14242f] aria-expanded:bg-[#14242f]/8 aria-expanded:text-[#14242f]"
                        : "text-white/70 hover:bg-white/8 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white",
                      isCurrent && (isLanding ? "text-[#14242f]" : "text-white"),
                    )}
                  >
                    {t(group.key ?? group.label)}
                    <ChevronRight
                      className={cn(
                        "size-3.5 rotate-90 opacity-60 transition-transform duration-200",
                        isOpen && "-rotate-90",
                      )}
                      aria-hidden
                    />
                  </Button>
                </div>
              );
            })}
            <Link
              href="/pricing"
              className={cn(
                "rounded-full px-3.5 py-2 text-[13.5px] font-medium transition-colors",
                isLanding
                  ? "text-[#14242f]/70 hover:bg-[#14242f]/6 hover:text-[#14242f]"
                  : "text-white/70 hover:bg-white/8 hover:text-white",
              )}
            >
              {t("navmkt.link.pricing")}
            </Link>
          </div>
        </div>

        <div className="hidden items-center gap-4 lg:flex">
          {/* The language switch sits with the account cluster, not in the
              trigger row: it is a preference, not a destination. Inline
              segments rather than a menu because this bar has room and a
              marketing visitor should see both languages without a click. */}
          <LanguageSwitcher
            locale={locale}
            label={t("lang.label")}
            labels={{ en: t("lang.en"), fr: t("lang.fr") }}
            variant="inline"
            className="mr-1"
          />
          {signedIn ? (
            <>
              <Link
                href="/chat"
                className={cn(
                  "whitespace-nowrap text-[13.5px] font-medium transition-colors",
                  isLanding ? "text-[#8f1a00] hover:text-[#6d1400]" : "text-white/85 hover:text-white",
                )}
              >
                {t("mkt.nav.openChat")}
                <ChevronRight className="ml-1 inline-block size-4 align-[-2px]" />
              </Link>
              <Link
                href="/dashboard/settings"
                aria-label={
                  name
                    ? t("mkt.nav.accountSettingsAria", { name })
                    : t("mkt.nav.accountSettings")
                }
                title={name ?? t("mkt.nav.account")}
                className="shrink-0 rounded-full ring-offset-2 ring-offset-transparent transition hover:ring-2 hover:ring-current/40 focus-visible:ring-2 focus-visible:ring-current/60 focus-visible:outline-none"
              >
                <Avatar className="size-9">
                  {image ? <AvatarImage src={image} alt={name ?? t("mkt.nav.account")} /> : null}
                  <AvatarFallback className="bg-primary/80 text-sm font-medium text-white dark:bg-white/15">
                    {initials ?? "…"}
                  </AvatarFallback>
                </Avatar>
              </Link>
            </>
          ) : (
            <Button
              render={<Link href="/sign-up" />}
              nativeButton={false}
              className="group h-10 rounded-full px-5 font-medium cursor-pointer"
            >
              {t("mkt.nav.getKey")}
              <ChevronRight className="size-4 transition-all group-hover:translate-x-0.5 duration-300" />
            </Button>
          )}
        </div>

        {/* Mobile: one sheet with the same groups, derived from NAV_GROUPS. */}
        <Sheet>
          <SheetTrigger
            render={
              <Button
                size="icon"
                className="h-10 w-10 rounded-full lg:hidden cursor-pointer"
                aria-label={t("mkt.nav.openMenu")}
              >
                <Equal className="size-4" />
              </Button>
            }
          />
          <SheetContent
            side="right"
            showCloseButton={false}
            className="flex flex-col gap-6 overflow-auto border-l border-border bg-background p-4 sm:p-6 no-scrollbar"
          >
            <SheetTitle className="sr-only">{t("mkt.nav.navigationMenu")}</SheetTitle>
            <SheetHeader className="flex-row items-center justify-between p-0">
              <SheetClose nativeButton={false} render={<Link href="/"><Logo /></Link>} />
              <SheetClose className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground hover:bg-primary hover:text-primary-foreground cursor-pointer">
                <X size={16} className="shrink-0" />
                <span className="sr-only">{t("mkt.nav.close")}</span>
              </SheetClose>
            </SheetHeader>

            <div className="flex flex-col gap-6">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="flex flex-col gap-1.5">
                  {/* The section label is a heading, not a link: the sheet has
                      no hover, so a trigger that opened a panel on hover would
                      be dead here. The links are listed flat instead. */}
                  <h3 className="px-3 text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                    {t(group.key ?? group.label)}
                  </h3>
                  {group.links.map((link) => (
                    <SheetClose
                      key={`${group.label}-${link.href}`}
                      nativeButton={false}
                      render={
                        <Link
                          href={link.href}
                          className="rounded-lg px-3 py-2 text-base font-normal text-foreground hover:bg-primary/10"
                        >
                          {t(link.key ?? link.label)}
                        </Link>
                      }
                    />
                  ))}
                </div>
              ))}
            </div>

            <div className="mt-auto flex flex-col gap-3">
              {/* A phone cannot reach the desktop cluster, so the switch has
                  to live here or the language is unreachable on mobile. */}
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("lang.label")}
                </span>
                <LanguageSwitcher
                  locale={locale}
                  label={t("lang.label")}
                  labels={{ en: t("lang.en"), fr: t("lang.fr") }}
                  variant="inline"
                />
              </div>
              {signedIn ? (
                <>
                  <div className="flex items-center gap-3 px-1">
                    <Avatar className="size-9 shrink-0">
                      {image ? <AvatarImage src={image} alt={name ?? t("mkt.nav.account")} /> : null}
                      <AvatarFallback className="text-sm font-medium">{initials ?? "…"}</AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm font-medium text-foreground">
                      {name ?? t("mkt.nav.signedIn")}
                    </span>
                  </div>
                  <SheetClose
                    render={
                      <Button
                        render={<Link href="/chat" />}
                        nativeButton={false}
                        className="group h-10 w-full rounded-full px-5 font-medium cursor-pointer"
                      >
                        {t("mkt.nav.openChat")}
                        <ChevronRight className="size-4 transition-all group-hover:translate-x-0.5 duration-300" />
                      </Button>
                    }
                  />
                  <SheetClose
                    nativeButton={false}
                    render={
                      <Link
                        href="/dashboard/settings"
                        className="px-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {t("mkt.nav.accountSettings")}
                      </Link>
                    }
                  />
                </>
              ) : (
                <SheetClose
                  render={
                    <Button
                      render={<Link href="/sign-up" />}
                      nativeButton={false}
                      className="group h-10 w-full rounded-full px-5 font-medium cursor-pointer"
                    >
                      {t("mkt.nav.getKey")}
                      <ChevronRight className="size-4 transition-all group-hover:translate-x-0.5 duration-300" />
                    </Button>
                  }
                />
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* THE PANEL. Absolutely positioned under the bar, full width, aligned to
          the same max-width container as the row so its left edge sits on the
          wordmark's. `data-open` drives the fade; it stays mounted so a moving
          pointer does not unmount the thing it is trying to reach. */}
      <div
        ref={panelRef}
        data-open={current ? "" : undefined}
        onMouseEnter={() => {
          if (closeTimer.current) clearTimeout(closeTimer.current);
        }}
        onMouseLeave={scheduleClose}
        className={cn(
          "absolute inset-x-0 top-full hidden lg:block",
          "transition-[opacity,transform] duration-200 ease-out",
          current ? "pointer-events-auto opacity-100 translate-y-0" : "pointer-events-none opacity-0 -translate-y-1",
        )}
      >
        {current ? (
          <div
            className={cn(
              "border-b shadow-xl",
              isLanding ? "border-[#14242f]/10 bg-[#fffbf4]" : "border-white/10 bg-[#0b0b0c]",
            )}
          >
            {/* The SAME container as the row above: same max-width, same
                padding. That is what puts the pitch column's left edge on the
                wordmark's without a hand-computed offset. */}
            <div className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-8 xl:px-16">
            <div className="grid w-full gap-x-12 gap-y-8 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
              {/* The pitch column: what this section IS, in one sentence. This
                  is the piece the old three-link bar never had room for. */}
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-[15px] leading-snug font-medium text-balance",
                    isLanding ? "text-[#14242f]" : "text-white",
                  )}
                >
                  {t(current.blurbKey ?? "") || current.blurb}
                </p>
              </div>

              <ul className="grid min-w-0 gap-1 sm:grid-cols-2">
                {current.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setOpenGroup(null)}
                      className={cn(
                        "group flex flex-col gap-1 rounded-xl px-3.5 py-3 transition-colors",
                        isLanding ? "hover:bg-[#14242f]/5" : "hover:bg-white/6",
                      )}
                    >
                      <span
                        className={cn(
                          "flex items-center gap-1.5 text-[14px] font-medium",
                          isLanding ? "text-[#14242f]" : "text-white",
                        )}
                      >
                        {t(link.key ?? link.label)}
                        <ChevronRight
                          className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60"
                          aria-hidden
                        />
                      </span>
                      {link.hint ? (
                        <span
                          className={cn(
                            "text-[12.5px] leading-snug",
                            isLanding ? "text-[#14242f]/60" : "text-white/55",
                          )}
                        >
                          {link.hintKey ? t(link.hintKey) : link.hint}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            </div>
          </div>
        ) : null}
      </div>

      {banner ? <MaintenanceBanner message={banner} /> : null}
    </nav>
  );
};

export default Navbar;
