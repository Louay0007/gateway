"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { NAV_GROUPS, type NavGroup, type NavLink as NavLinkData } from "@/lib/marketing/nav";
import { useLocale, useT } from "@/lib/i18n/client";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

import "./navbar.css";

/**
 * The marketing header — the cursor-landing nav, ported verbatim in
 * structure, classes and behaviour, and driven by `NAV_GROUPS` so the
 * desktop flyouts and the mobile menu cannot drift.
 *
 * The landing nav is light cream everywhere, so there is no tone: the
 * rainbow banner and the dark-glass treatment of the old bar are gone.
 * What the portal adds on top of the landing original:
 *
 *   - signed-in state: the avatar replaces "Sign in" and the primary
 *     pill becomes "Open chat" (the landing is anonymous-only);
 *   - the language switcher, in the actions cluster on desktop and
 *     above the mobile CTAs;
 *   - `active` marks the current page with `aria-current`.
 *
 * The flyout is CSS-driven off the `active` class, exactly as in the
 * landing: hover opens, leaving closes, Escape and outside clicks
 * close, and the caret button toggles for touch and keyboard.
 */

type TopItem =
  | { kind: "group"; group: NavGroup }
  | { kind: "link"; link: NavLinkData };

const TOP: TopItem[] = [
  ...NAV_GROUPS.map((group) => ({ kind: "group" as const, group })),
  {
    kind: "link",
    link: { label: "Pricing", key: "navmkt.link.pricing", href: "/pricing" },
  },
];

function Icon({ kind }: { kind?: "close" | "back" | "menu" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path
        d={
          kind === "close"
            ? "M6 18L18 6M6 6l12 12"
            : kind === "back"
              ? "M15.75 19.5 8.25 12l7.5-7.5"
              : "M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
        }
      />
    </svg>
  );
}

const Navbar = ({
  active,
  signedIn = false,
  name = null,
  image = null,
  initials = null,
}: {
  active?: string;
  signedIn?: boolean;
  name?: string | null;
  image?: string | null;
  initials?: string | null;
}) => {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);
  const header = useRef<HTMLElement>(null);

  const close = () => {
    setMobile(false);
    setSub(null);
    setOpen(null);
    setContext(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onOutside = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) {
        setOpen(null);
        setContext(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobile ? "hidden" : "";
  }, [mobile]);

  // "CLI" -> "/cli", "Connect" -> "/connect": the same slug rule the old
  // bar used, so `active` keeps working on every page unchanged.
  const currentHref = active ? `/${active.toLowerCase().replace(/\s+/g, "-")}` : null;

  const labelOf = (link: NavLinkData) => t(link.key ?? link.label);
  const hintOf = (link: NavLinkData) => (link.hintKey ? t(link.hintKey) : link.hint);

  const renderLink = (link: NavLinkData, className?: string) => (
    <Link
      href={link.href}
      className={className}
      aria-current={link.href === currentHref ? "page" : undefined}
      {...(link.external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {labelOf(link)}
      {link.hint ? <span className="external"> ↗</span> : null}
    </Link>
  );

  const languageSwitcher = (
    <LanguageSwitcher
      locale={locale}
      label={t("lang.label")}
      labels={{ en: t("lang.en"), fr: t("lang.fr") }}
      variant="menu"
    />
  );

  return (
    <div className="site-navigation-root">
      <header id="site-header" ref={header}>
        <div className="nav-container">
          <a className="skip" href="#main">
            Skip to content
          </a>
          <a
            className="logo"
            href="/"
            aria-label="Zaino AI homepage"
            onContextMenu={(e) => {
              e.preventDefault();
              setContext({ x: e.clientX, y: e.clientY });
            }}
          >
            <img src="/logo/zaino-logo.svg" alt="Zaino AI" />
          </a>

          <nav className="desktop" aria-label="Main navigation">
            <ul>
              {TOP.map((item) =>
                item.kind === "group" ? (
                  <li
                    key={item.group.label}
                    className={open === item.group.label ? "active" : ""}
                    onMouseEnter={() => setOpen(item.group.label)}
                    onMouseLeave={() => setOpen(null)}
                  >
                    <Link
                      href={item.group.links[0]?.href ?? "/"}
                      className="nav-link"
                      aria-current={item.group.links[0]?.href === currentHref ? "page" : undefined}
                    >
                      {t(item.group.key ?? item.group.label)}
                    </Link>
                    <button
                      className="caret"
                      aria-label={`Expand ${item.group.label} menu`}
                      aria-expanded={open === item.group.label}
                      onClick={() => setOpen(open === item.group.label ? null : item.group.label)}
                    >
                      ↓
                    </button>
                    <div className="flyout" inert={open !== item.group.label ? true : undefined}>
                      <div className="card">
                        <p className="flyout-blurb">
                          {t(item.group.blurbKey ?? "") || item.group.blurb}
                        </p>
                        <ul className="flyout-links">
                          {item.group.links.map((link) => (
                            <li key={link.href}>
                              {renderLink(link, "sub-link")}
                              {link.hint ? <small className="sub-hint">{hintOf(link)}</small> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </li>
                ) : (
                  <li key={item.link.href}>
                    {renderLink(item.link, "nav-link")}
                  </li>
                ),
              )}
            </ul>
          </nav>

          <div className="actions">
            {languageSwitcher}
            {signedIn ? (
              <>
                <Link
                  href="/dashboard/settings"
                  aria-label={
                    name ? t("mkt.nav.accountSettingsAria", { name }) : t("mkt.nav.accountSettings")
                  }
                  title={name ?? t("mkt.nav.account")}
                >
                  <Avatar className="size-9 shrink-0">
                    {image ? <AvatarImage src={image} alt={name ?? t("mkt.nav.account")} /> : null}
                    <AvatarFallback className="text-sm font-medium">{initials ?? "…"}</AvatarFallback>
                  </Avatar>
                </Link>
                <Link href="/contact" className="pill contact">
                  <span className="full-contact">{t("navmkt.link.contact")}</span>
                  <span className="short-contact">{t("navmkt.link.contact")}</span>
                </Link>
                <Link href="/download" className="pill download">
                  {t("navmkt.link.download")}
                </Link>
                <Link href="/chat" className="pill primary">
                  {t("mkt.nav.openChat")}
                </Link>
              </>
            ) : (
              <>
                <Link href="/sign-in" className="sign-in">
                  {t("mkt.nav.signIn")}
                </Link>
                <Link href="/contact" className="pill contact">
                  <span className="full-contact">{t("navmkt.link.contact")}</span>
                  <span className="short-contact">{t("navmkt.link.contact")}</span>
                </Link>
                <Link href="/download" className="pill download">
                  {t("navmkt.link.download")}
                </Link>
                <Link href="/sign-up" className="pill primary">
                  {t("mkt.nav.getKey")}
                </Link>
              </>
            )}
          </div>

          <button
            className="mobile-toggle"
            aria-label="Open navigation"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
          >
            <Icon />
          </button>
        </div>

        {context ? (
          <div className="brand-menu" style={{ left: context.x, top: context.y }}>
            <Link href="/about">About</Link>
          </div>
        ) : null}

        <nav
          className={`mobile-nav${mobile ? " is-open" : ""}`}
          aria-label="Mobile navigation"
          inert={!mobile ? true : undefined}
        >
          <div className="mobile-heading">
            {sub ? (
              <button aria-label="Back to main navigation" onClick={() => setSub(null)} className="back">
                <Icon kind="back" />
              </button>
            ) : null}
            <button aria-label="Close navigation" onClick={close}>
              <Icon kind="close" />
            </button>
          </div>
          <div className="mobile-content" key={sub ?? "main"}>
            {sub ? <div className="submenu-label">{sub}</div> : null}
            <ul>
              {sub ? (
                NAV_GROUPS.find((g) => g.label === sub)!.links.map((link, index) => (
                  <li key={link.href} style={{ animationDelay: `${index * 20}ms` }}>
                    {renderLink(link)}
                  </li>
                ))
              ) : (
                TOP.map((item, index) =>
                  item.kind === "group" ? (
                    <li key={item.group.label} style={{ animationDelay: `${index * 20}ms` }}>
                      <button onClick={() => setSub(item.group.label)} aria-expanded="false">
                        {t(item.group.key ?? item.group.label)}
                        <span className="mobile-arrow" aria-hidden>
                          →
                        </span>
                      </button>
                    </li>
                  ) : (
                    <li key={item.link.href} style={{ animationDelay: `${index * 20}ms` }}>
                      {renderLink(item.link)}
                    </li>
                  ),
                )
              )}
            </ul>
          </div>
          <div className="mobile-ctas">
            <LanguageSwitcher
              locale={locale}
              label={t("lang.label")}
              labels={{ en: t("lang.en"), fr: t("lang.fr") }}
              variant="inline"
            />
            {signedIn ? (
              <>
                <Link href="/chat" className="pill primary">
                  {t("mkt.nav.openChat")}
                </Link>
                <Link href="/contact" className="pill">
                  {t("navmkt.link.contact")}
                </Link>
              </>
            ) : (
              <>
                <Link href="/sign-up" className="pill primary">
                  {t("mkt.nav.getKey")}
                </Link>
                <Link href="/contact" className="pill">
                  {t("navmkt.link.contact")}
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>
    </div>
  );
};

export default Navbar;
