/**
 * AdminSidebar — navigation for the operations console.
 *
 * A SEPARATE component from the product's `AppSidebar`, not a variant of
 * it. The customer shell is built around `ShellIdentityProvider` and the
 * customer's own org; an operator has no org, and wiring a provider that
 * would always resolve to nothing just to reuse six list items would put
 * a null-check on every render. The information architecture is also
 * genuinely different — an operator asks "who is affected?", "did the
 * collector die?" and "what did we refund?", none of which appear in the
 * product nav at all.
 *
 * VISIBILITY IS FILTERED BY ROLE, NOT DISABLED. A `read_only` analyst
 * has no reason to see "Staff" links to pages that would answer 403, and
 * a disabled link is noise. The routes remain the authority; this only
 * decides what is offered.
 *
 * The role comes from the server layout (`currentStaffSession()`), which
 * re-reads `staff_users` on every request — so a revoked operator loses
 * the whole console on their next navigation, with no session to wait out.
 */

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT, useLocale } from "@/lib/i18n/client";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import {
  Activity,
  Building2,
  CreditCard,
  FileClock,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Layers,
  Receipt,
  Repeat,
  Ticket,
  UserSearch,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { adminSignOutAction } from "@/lib/auth/admin-actions";
import { staffAtLeast, type StaffRole } from "@/lib/auth/staff-roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
} from "@/components/ui/sidebar";

interface AdminNavItem {
  title: string;
  /** Dictionary key for `title`; `title` stays as the English fallback. */
  key: string;
  href: string;
  icon: LucideIcon;
  /** Minimum staff role that is OFFERED this link. Routes still gate. */
  minRole: StaffRole;
  /** Count badge, e.g. payments waiting for review. */
  badge?: number;
}

/**
 * Order is OPERATIONAL, not alphabetical: the two lists an operator works
 * from every day first, then the money views, then the settings-ish
 * surfaces. "Pipeline" is also the landing page, because `/admin` itself
 * is the gate form and redirects onward — so the first nav item is
 * wherever that redirect lands.
 *
 * THERE IS NO "OVERVIEW" ITEM. It pointed at `/admin`, which never
 * renders a page of its own: it shows the access-code form and 302s to
 * `/admin/ops`. A link that always bounces is worse than no link, and
 * the active-state logic below had to special-case it just to stop it
 * lighting up on every route.
 *
 * `minRole` is the role that is OFFERED the link. Every entry is
 * `read_only`, and that is correct rather than lazy: the corresponding
 * GETs really are open to any staff role, and the WRITE controls inside
 * Plans and Staff are what require `owner` (`canEdit` / `canManage` on
 * those pages). Hiding the whole page from a `support` operator would
 * take away read access they legitimately have; the filter exists so a
 * future read-restricted page can express that, not so these ones can
 * pretend to.
 */
const NAV: AdminNavItem[] = [
  { title: "Pipeline", key: "admin.nav.ops", href: "/admin/ops", icon: Activity, minRole: "read_only" },
  // People before accounts: a support call almost always starts with a person
  // ("jane@acme.com"), and the org is only reachable once you know which one.
  { title: "Customers", key: "admin.nav.customers", href: "/admin/customers", icon: UserSearch, minRole: "read_only" },
  { title: "Accounts", key: "admin.nav.orgs", href: "/admin/orgs", icon: Building2, minRole: "read_only" },
  { title: "Subscriptions", key: "admin.nav.subscriptions", href: "/admin/subscriptions", icon: Repeat, minRole: "read_only" },
  { title: "Payments", key: "admin.nav.payments", href: "/admin/payments", icon: Wallet, minRole: "read_only" },
  { title: "Invoices", key: "admin.nav.invoices", href: "/admin/invoices", icon: FileText, minRole: "read_only" },
  { title: "Usage & margin", key: "admin.nav.usage", href: "/admin/usage", icon: LayoutDashboard, minRole: "read_only" },
  { title: "Credits", key: "admin.nav.credits", href: "/admin/credits", icon: CreditCard, minRole: "read_only" },
  { title: "Trials", key: "admin.nav.trials", href: "/admin/trials", icon: Ticket, minRole: "read_only" },
  { title: "Audit", key: "admin.nav.audit", href: "/admin/audit", icon: FileClock, minRole: "read_only" },
  { title: "Recovery", key: "admin.nav.system", href: "/admin/system", icon: LifeBuoy, minRole: "read_only" },
  { title: "Plans", key: "admin.nav.plans", href: "/admin/plans", icon: Layers, minRole: "read_only" },
  { title: "Staff", key: "admin.nav.staff", href: "/admin/staff", icon: Users, minRole: "read_only" },
];

export function AdminSidebar({
  role,
  username,
  waitingCount = 0,
}: {
  role: StaffRole;
  /** The console login name, not an email: this shell has no email concept. */
  username: string | null;
  waitingCount?: number;
}) {
  const t = useT();
  const locale = useLocale();
  const pathname = usePathname();

  // Prefix match, so the drill-down at `/admin/orgs/<id>` keeps Accounts
  // lit — it is still the Accounts section. The bare `/admin` prefix is
  // what made the old "Overview" entry light up on every route at once,
  // which is why the landing entry is `/admin/ops` and not `/admin`.
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const visible = NAV.filter((item) => staffAtLeast(role, item.minRole));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center border-b border-sidebar-border">
        <Link
          href="/admin/ops"
          aria-label={t("admin.sidebar.consoleAria")}
          className="flex items-center rounded-md focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
        >
          <span className="px-2 text-sm font-semibold tracking-tight">{t("admin.operations")}</span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t("admin.sidebar.console")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visible.map((item) => {
                const count = 0;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={isActive(item.href)}
                      tooltip={t(item.key ?? item.title)}
                      render={<Link href={item.href} />}
                    >
                      <item.icon />
                      <span>{t(item.key ?? item.title)}</span>
                      {count > 0 ? (
                        <Badge variant="default" className="ml-auto tabular-nums">
                          {count}
                        </Badge>
                      ) : null}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="flex flex-col gap-2 px-2 py-2">
          {username ? (
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">{username}</p>
              <Badge variant="outline" className="mt-1">
                {t("admin.sidebar.staffRole", { role })}
              </Badge>
            </div>
          ) : null}
          <div className="border-t border-sidebar-border pt-2">
            <LanguageSwitcher
              locale={locale}
              label={t("lang.label")}
              labels={{ en: t("lang.en"), fr: t("lang.fr") }}
              variant="inline"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard" />}
          >
            {t("admin.sidebar.customerView")}
          </Button>
          <form action={adminSignOutAction}>
            <Button variant="ghost" size="sm" type="submit" className="w-full">
              <LogOut />
              {t("admin.sidebar.signOut")}
            </Button>
          </form>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}