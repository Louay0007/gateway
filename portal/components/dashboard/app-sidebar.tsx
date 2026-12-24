"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { useTheme } from "next-themes";
import {
  LogOut,
  Moon,
  Sun,
  UserRound,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { signOutAction } from "@/lib/auth/actions";
import Logo from "@/assets/logo/logo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { navMain, navSecondary } from "@/components/dashboard/nav";
import { useShellIdentity } from "@/components/dashboard/shell-identity";
import { Button } from "@/components/ui/button";

/**
 * AppSidebar — the product shell's navigation.
 *
 * The desktop nav is the whole information architecture of the signed-in
 * app (Overview / Usage / API keys / Billing, then Settings and the
 * staff-only console); below `md` the shadcn sidebar component turns
 * the same tree into a Sheet, so there is one nav list to maintain.
 * `tooltip` on each button is what makes the collapsed rail usable:
 * labels appear on hover when the icons-only strip is showing.
 *
 * `isStaff` comes from the layout, which resolved it from `staff_users`
 * on the server. `staffOnly` entries are FILTERED OUT rather than
 * disabled: a customer has no reason to see the staff console at all, and a
 * disabled link to a 403 is noise. The routes stay the authority — this
 * only decides what is offered.
 */
export function AppSidebar({ isStaff = false }: { isStaff?: boolean } = {}) {
  const t = useT();
  const { state } = useSidebar();
  const { org, bundle } = useShellIdentity();
  // Unknown counts as locked, so a free account never sees links flash in.
  const hasPlan = bundle ? bundle.account.kind !== "free" : false;
  const pathname = usePathname();
  const collapsed = state === "collapsed";
  const active = (href: string) => {
    // A nav entry may carry a query (`/dashboard/settings?tab=profile`) to
    // pick a landing tab. `usePathname()` never returns a query, so
    // comparing the raw href left that entry permanently un-highlighted.
    const path = href.split("?")[0];
    return path === "/dashboard"
      ? pathname === "/dashboard"
      : pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center border-b border-sidebar-border">
        <Link
          href="/dashboard"
          aria-label={t("shell.sidebar.dashboardAria")}
          className={cn(
            "flex items-center rounded-md focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
            collapsed && "justify-center",
          )}
        >
          {/* Collapsed the rail is 3rem wide: the wordmark would clip, so
              the mark carries the brand alone. */}
          <Logo wordmark={!collapsed} />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t("nav.platform")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navMain.filter((item) => !item.planOnly || hasPlan).map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    render={<Link href={item.href} />}
                    isActive={active(item.href)}
                    tooltip={t(item.key)}
                  >
                    <item.icon />
                    <span>{t(item.key)}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>{t("nav.account")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navSecondary
                .filter((item) => !item.staffOnly || isStaff)
                .map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    render={<Link href={item.href} />}
                    isActive={active(item.href)}
                    tooltip={t(item.key)}
                  >
                    <item.icon />
                    <span>{t(item.key)}</span>
                  </SidebarMenuButton>
                  {item.staffOnly ? (
                    <Badge
                      variant="outline"
                      className="pointer-events-none absolute top-1.5 right-1.5 group-data-[collapsible=icon]:hidden"
                    >
                      {t("shell.sidebar.staff")}
                    </Badge>
                  ) : null}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <ThemeToggle collapsed={collapsed} />
        <SidebarMenu>
          <SidebarMenuItem>
            <UserMenu collapsed={collapsed} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function ThemeToggle({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={dark ? t("shell.sidebar.themeLight") : t("shell.sidebar.themeDark")}
          onClick={() => setTheme(dark ? "light" : "dark")}
          // The accessible name MUST contain the visible label ("Light" /
          // "Dark") or axe flags a label-content-name mismatch: a screen
          // reader user hears a name that shares no word with what is on
          // screen. Keep the visible word and append the action.
          aria-label={dark ? t("shell.sidebar.darkAria") : t("shell.sidebar.lightAria")}
        >
          {mounted && dark ? <Moon /> : <Sun />}
          <span>{dark ? t("shell.sidebar.dark") : t("shell.sidebar.light")}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const { isMobile } = useSidebar();
  const { org, role, user, bundle } = useShellIdentity();
  const planLabel =
    bundle?.account.kind === "free" ? t("shell.sidebar.free") : (bundle?.plan?.name ?? null);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md p-2 text-left text-sm outline-none ring-sidebar-ring transition-colors hover:bg-sidebar-accent focus-visible:ring-2 aria-expanded:bg-sidebar-accent"
            aria-label={t("shell.sidebar.accountMenu")}
          >
          {user?.image ? (
            <Avatar className="size-8 shrink-0">
              <AvatarImage src={user.image} alt={user.name || t("nav.account")} />
              <AvatarFallback className="text-xs font-medium">
                {user ? user.initials : "…"}
              </AvatarFallback>
            </Avatar>
          ) : (
            <Avatar className="size-8 shrink-0">
              <AvatarFallback className="text-xs font-medium">
                {user ? user.initials : "…"}
              </AvatarFallback>
            </Avatar>
          )}
          {!collapsed || isMobile ? (
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-medium">{(user?.name || org?.name) ?? t("nav.account")}</span>
                {planLabel ? (
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    {planLabel}
                  </Badge>
                ) : null}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {user?.email ?? org?.name ?? ""}
              </span>
            </span>
          ) : null}
        </button>
        }
      />
      <DropdownMenuContent side={isMobile ? "bottom" : "right"} align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="grid gap-0.5 font-normal">
            <span className="text-sm font-medium">{org?.name ?? t("nav.account")}</span>
            <span className="text-xs text-muted-foreground">{role ? t("common.role", { role }) : ""}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/dashboard/settings?tab=profile" />}>
          <UserRound />
          {t("shell.sidebar.accountSettings")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <Button
            type="submit"
            variant="ghost"
            className="w-full justify-start gap-2 px-2 py-1.5 text-sm text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut />
            {t("nav.signOut")}
          </Button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
