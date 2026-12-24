"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { usePathname, useRouter } from "next/navigation";
import { useT, useLocale } from "@/lib/i18n/client";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import {
  Bell,
  KeyRound,
  Moon,
  Search,
  Sun,
} from "lucide-react";

import { signOutAction } from "@/lib/auth/actions";
import { titleKeyForPath } from "@/components/dashboard/nav";
import { useShellIdentity } from "@/components/dashboard/shell-identity";
import { relativeTime, usd } from "@/lib/dashboard/format";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/astryxdesign";
import { SidebarTrigger } from "@/components/ui/sidebar";

/**
 * SiteHeader — the sticky bar every product page renders under.
 *
 * Layout mirrors the marketing/auth shells' discipline: trigger + title
 * on the start edge, a quiet action cluster on the end edge, and the
 * `min-w-0` rule the shell layout documents (a flex row's min-width is
 * `auto`, so the title must be allowed to truncate rather than push the
 * actions off-canvas at tablet widths).
 *
 * Keyboard: ⌘K / Ctrl-K opens search from anywhere. The dialog keeps
 * focus trapped (Radix) and returns it to the trigger on close.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    // The height carries the top inset as well as the 64px bar, matching
    // ChatHeader: with `viewportFit: 'cover'` the page paints under the
    // status bar, so a flat h-16 put the controls there. The horizontal
    // gutter and icon gaps tighten on a phone so the title keeps room.
    <header className="sticky top-0 z-20 flex h-[calc(4rem+env(safe-area-inset-top))] shrink-0 items-center gap-1.5 border-b bg-background/95 px-2.5 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:gap-3 sm:px-6">
      <SidebarTrigger aria-label={t("nav.openMenu")} className="size-9 shrink-0 sm:size-7" />
      <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold sm:text-lg">
        {t(titleKeyForPath(pathname))}
      </h1>
      <div className="flex shrink-0 items-center gap-0 sm:gap-1">
        {/* Between search and account: a preference belongs with the account
            cluster, not beside the page title where it would read as
            navigation. Compact (globe + the current code) because this row is
            16px tall and a full switcher would out-weigh the page title. */}
        <LanguageSwitcher
          locale={locale}
          label={t("lang.label")}
          labels={{ en: t("lang.en"), fr: t("lang.fr") }}
          align="end"
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSearchOpen(true)}
          className="hidden items-center gap-2 text-muted-foreground sm:flex"
          aria-label={t("header.searchPlaceholder")}
        >
          <Search />
          <span>{t("common.search")}</span>
          <Kbd keys="mod+k" className="ml-2 hidden md:inline-flex" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSearchOpen(true)}
          className="size-9 sm:hidden"
          aria-label={t("shell.header.searchAria")}
        >
          <Search />
        </Button>

        <AccountStatusMenu />

        <HeaderThemeToggle />

        <HeaderUserMenu onNavigate={() => router.push("/dashboard/settings?tab=profile")} />
      </div>

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}

function HeaderThemeToggle() {
  const t = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="size-9 sm:size-8"
      aria-label={dark ? t("shell.header.switchLight") : t("shell.header.switchDark")}
    >
      {mounted && dark ? <Moon /> : <Sun />}
    </Button>
  );
}

/**
 * AccountStatusMenu — real account facts, not a notification feed.
 *
 * This was a bell opening three hardcoded notifications ("You've used 2%
 * of included spend", "Entitlements synced", "October invoice available")
 * that were true of nobody in particular. There is no notifications
 * endpoint and none is warranted, so rather than keep a bell that lies,
 * the affordance now reports the account state a customer would otherwise
 * have to go hunting for: which plan, how much spent this period, how many
 * keys, and whether the gateway has the limits it should.
 *
 * The unread dot only appears when something is genuinely off — a failed
 * entitlement sync or a `past_due` subscription — so a dot on the bell
 * means something again.
 */
function AccountStatusMenu() {
  const t = useT();
  const locale = useLocale();
  const { bundle } = useShellIdentity();
  const plan = bundle?.plan ?? null;
  const spent = bundle?.usage.costCustomerUsd ?? 0;
  const included = plan ? plan.includedSpendCents / 100 : 0;
  const pct = included > 0 ? Math.round((spent / included) * 100) : 0;

  const problem =
    bundle?.entitlement?.status === "failed" || bundle?.state === "past_due";

  const facts: { label: string; value: string }[] = [
    { label: t("shell.header.plan"), value: plan?.name ?? t("common.none") },
    {
      label: t("shell.header.spendPeriod"),
      value:
        included && plan
          ? t("shell.header.spendOf", {
              spent: usd(spent),
              included: usd(plan.includedSpendCents / 100),
              pct: String(pct),
            })
          : usd(spent),
    },
    {
      label: t("shell.header.activeKeys"),
      value: bundle?.keys.max
        ? t("shell.header.keysOf", {
            active: String(bundle.keys.active ?? 0),
            max: String(bundle.keys.max),
          })
        : String(bundle?.keys.active ?? 0),
    },
    {
      label: t("shell.header.gatewayLimits"),
      value: bundle?.entitlement?.syncedAt
        ? t("shell.header.synced", {
            when: relativeTime(bundle.entitlement.syncedAt, locale),
          })
        : t("shell.header.notSynced"),
    },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("header.accountStatus")}
            className="size-9 sm:size-8"
          >
            <span className="relative">
              <Bell />
              {problem ? (
                <span
                  aria-hidden
                  className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-destructive"
                />
              ) : null}
            </span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("header.accountStatus")}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <dl className="grid gap-2 px-2 py-1.5 text-sm">
          {facts.map((f) => (
            <div key={f.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className="text-right font-medium tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
        {problem ? (
          <>
            <DropdownMenuSeparator />
            <p className="px-2 py-1.5 text-xs text-destructive">
              {bundle?.entitlement?.status === "failed"
                ? t("shell.header.entitlementFailed")
                : t("shell.header.paymentFailed")}
            </p>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HeaderUserMenu({ onNavigate }: { onNavigate: () => void }) {
  const t = useT();
  const { user, role } = useShellIdentity();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" className="ml-0.5 size-9 rounded-full sm:ml-1 sm:size-8" aria-label={t("nav.account")}>
            <Avatar className="size-8 shrink-0">
              {user?.image ? (
                <AvatarImage src={user.image} alt={user.name || t("nav.account")} />
              ) : null}
              <AvatarFallback className="text-xs font-medium">
                {user ? user.initials : "…"}
              </AvatarFallback>
            </Avatar>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="grid gap-0.5 font-normal">
            <span className="truncate text-sm font-medium">
              {user?.name || user?.email || t("nav.account")}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {[user?.email, role ? t("common.role", { role }) : null].filter(Boolean).join("  •  ")}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onNavigate}>{t("nav.settings")}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <Button
            type="submit"
            variant="ghost"
            className="w-full justify-start gap-2 px-2 py-1.5 text-sm text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            {t("nav.signOut")}
          </Button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Quick search over the product surface — no backend, just navigation. */
function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const router = useRouter();

  const items = React.useMemo(
    () => [
      { label: t("nav.overview"), href: "/dashboard", hint: t("header.search.overview") },
      { label: t("nav.docs"), href: "/dashboard/docs", hint: t("header.search.docs") },
      { label: t("nav.usage"), href: "/dashboard/usage", hint: t("header.search.usage") },
      { label: t("nav.keys"), href: "/dashboard/keys", hint: t("header.search.keys") },
      { label: t("nav.billing"), href: "/dashboard/billing", hint: t("header.search.billing") },
      { label: t("nav.settings"), href: "/dashboard/settings?tab=profile", hint: t("header.search.settings") },
    ],
    [t],
  );

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("common.search")}
      description={t("header.searchHint")}
      className="sm:max-w-md"
    >
      <CommandInput placeholder={t("header.searchPlaceholder")} />
      <CommandList>
        <CommandEmpty>{t("shell.header.noPages")}</CommandEmpty>
        <CommandGroup>
          {items.map((item) => (
            <CommandItem
              key={item.href}
              value={`${item.label} ${item.hint} ${item.href}`}
              onSelect={() => go(item.href)}
            >
              <span className="grid flex-1 leading-tight">
                <span className="font-medium">{item.label}</span>
                <span className="text-xs text-muted-foreground">{item.hint}</span>
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      <div className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <KeyRound className="size-3" />
        {t("shell.header.pagesOnly")}
      </div>
    </CommandDialog>
  );
}
