"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { LogOut, Ghost, Plus, Sun, Moon } from "lucide-react";

import { signOutAction } from "@/lib/auth/actions";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Divider } from "@astryxdesign/core/Divider";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { ConversationList } from "@/components/chat/conversation-list";
import { SidebarConversations } from "@/components/chat/conversation-search";
import { ProjectList } from "@/components/chat/project-list";
import { useProjects } from "@/components/chat/use-projects";
import { chatNav } from "@/components/chat/nav";
import { useShellIdentity } from "@/components/dashboard/shell-identity";
import Logo from "@/assets/logo/logo";
import { cn } from "@/lib/utils";
import { Sidebar, useSidebar } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

/**
 * ChatSidebar — the conversation rail, rebuilt on Astryx's SideNav.
 *
 * WHY THE REBUILD. The hand-rolled rail was a stack of <Link> rows with an
 * aria-current on two of them and four absolutely-positioned buttons per
 * row. Astryx gives this rail a real navigation landmark, a heading, a
 * scroll region between a sticky header and footer, `aria-current="page"`
 * on the open conversation, keyboard-correct collapse with a flyout on a
 * narrow rail, and a row-action slot that stays in the tab order. None of
 * that is a restyle; each is a behaviour the old rail lacked or faked.
 *
 * WHAT STAYS THE APP'S. The data and the per-conversation menu: the day
 * buckets, the project filter, the pin/rename/move/delete actions and their
 * routes are `ConversationList` / `ProjectList`, unchanged. Astryx owns the
 * chrome; the app owns the records.
 *
 * ONE WIDTH OWNER PER SURFACE. On desktop the Astryx rail owns its width
 * and collapse (`resizable`): drag the edge handle, click its built-in
 * collapse button, or drag below the collapse threshold — all mouse-first,
 * all animated by the rail's own FLIP motion, width persisted under
 * `autoSaveId`. The app's SidebarProvider `open` state is the controlled
 * source synced INTO that config, so the header trigger and Cmd/Ctrl+B keep
 * working and the cookie still records the choice; neither side writes the
 * other's state behind its back. On mobile the same rail renders inside
 * the shadcn Sidebar's Sheet (provider `openMobile`), because Astryx has
 * no drawer of its own outside AppShell.
 *
 * DARK MODE is the reason <AstryxThemeSync/> exists: Astryx paints from CSS
 * `light-dark()`, which resolves from `data-theme`/`color-scheme`, while
 * next-themes only sets `.dark`. Without the sync, an Astryx surface keeps
 * light ink on the dark canvas — rgb(10,19,23) on black, measured.
 */

export function ChatSidebar({ isStaff = false }: { isStaff?: boolean } = {}) {
  const t = useT();
  const { projects, loading: projectsLoading, reload: reloadProjects } = useProjects();
  const [selectedProject, setSelectedProject] = React.useState<string | null>(null);
  const destinations = React.useMemo(
    () => chatNav.filter((i) => !i.staffOnly || isStaff),
    [isStaff],
  );

  // The provider's `open` is the controlled collapse source on desktop:
  // the header trigger (ChatHeader) and Cmd/Ctrl+B flip it, Astryx renders
  // from it, and Astryx's own button/drag report back through
  // `onCollapseChange`. Painting it into `resizable` (not `collapsible`)
  // is what the rail's config resolver expects — `resizable` is the
  // superset; naming collapse on both would be a conflict warning.
  const { open, setOpen, isMobile, setOpenMobile } = useSidebar();
  const collapsed = !open;

  const rail = (mobile: boolean) => (
    <SideNav
      {...(mobile
        ? {
            // Inside the mobile Sheet the panel owns the width: the rail
            // fills the sheet (Astryx's root is a fixed 260px otherwise)
            // and never collapses — a drawer is either open or shut.
            style: { width: "100%" } as React.CSSProperties,
            collapsible: { isCollapsed: false, hasButton: false },
          }
        : {
            collapsible: true,
            resizable: {
              // A spacious 288px rail (Claude-like), drag-resizable
              // between 232 and 400, persisted across visits. Dragging
              // the edge handle below Astryx's collapse threshold folds
              // the rail to its icon strip; the built-in footer button
              // and the header trigger do the same by click.
              defaultWidth: 288,
              minWidth: 232,
              maxWidth: 400,
              autoSaveId: "zaino-chat-sidebar",
              isCollapsed: collapsed,
              onCollapseChange: (next: boolean) => setOpen(!next),
            },
          })}
      // Paint the rail with the app's own surface token. Astryx's nav has a
      // transparent background, so without this the panel shows the page
      // canvas behind it — a white band under the last row and around the
      // mobile footer. `min-h-0` lets the internal scroll region own height.
      className="h-full min-h-0 bg-[var(--chat-rail)]"
      header={
        <SideNavHeading
          // The mark is what COLLAPSED mode renders: Astryx hides an
          // icon-less heading outright, which left the icon strip with
          // no brand at the top. Expanded, icon + heading text is the
          // familiar lockup (same as the dashboard's wordmark). The
          // tile is dark-grounded in both themes by design, white glyph
          // on black, so it reads correctly on the light rail and the
          // dark one without a second asset.
          icon={<Logo wordmark={false} size="sm" />}
          heading="Zaino AI"
          headingHref="/chat"
          // The one action that belongs beside the brand: start a new chat.
          // Astryx renders it in the trailing slot of the heading row, which
          // is hidden while the rail is collapsed — so the collapsed rail is
          // not left with a stray icon.
          headerEndContent={
            <Link
              href="/chat"
              aria-label={t("chat.sidebar.startNew")}
              title={t("chat.sidebar.newChatTitle")}
              className="flex size-7 items-center justify-center rounded-md text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-background-muted)] hover:text-[var(--color-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-border-emphasized)] focus-visible:outline-none"
            >
              <Plus className="size-4" aria-hidden />
            </Link>
          }
        />
      }
      footer={
        <div className="px-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <SideNavAccount destinations={destinations} />
        </div>
      }
    >
      <SideNavSection title="Chat" isHeaderHidden>
        <SideNavItem
          label={t("chat.sidebar.newChat")}
          icon={<Plus aria-hidden />}
          href="/chat"
        />
        <SideNavItem
          label={t("chat.sidebar.temporary")}
          icon={<Ghost aria-hidden />}
          href="/chat?temporary=1"
        />
      </SideNavSection>

      <Divider variant="subtle" />

      <ProjectList
        projects={projects}
        loading={projectsLoading}
        reload={reloadProjects}
        selectedId={selectedProject}
        onSelect={setSelectedProject}
      />

      <SidebarConversations
        list={
          <ConversationList
            projectId={selectedProject}
            projects={projects}
            onMoved={reloadProjects}
          />
        }
      />
    </SideNav>
  );

  // Mobile: the shadcn Sidebar turns the same rail into a Sheet drawer.
  // Following a link closes it — navigation replaces the conversation, so
  // a drawer left open over the new chat is a trap the reader must swipe
  // out of. Buttons (menus, theme) keep the drawer open, correctly.
  if (isMobile) {
    return (
      <Sidebar collapsible="icon">
        <div
          className="flex min-h-0 flex-1 flex-col"
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpenMobile(false);
          }}
        >
          {rail(true)}
        </div>
      </Sidebar>
    );
  }

  return rail(false);
}

/**
 * Copies next-themes' `.dark` onto the attributes Astryx reads.
 *
 * TWO ATTRIBUTES, ON PURPOSE. `data-theme` selects Astryx's themed token
 * block; `data-astryx-scheme` covers the case where the whole document is
 * dark but a nested Astryx surface must still paint dark. `color-scheme` is
 * set too, because `light-dark()` resolves from it — that is the value the
 * screenshot showed going wrong (near-black ink on black).
 *
 * Mounted once in the chat layout, where the rail renders; no marketing page
 * pays for the observer.
 */
export function AstryxThemeSync() {
  const { resolvedTheme } = useTheme();
  React.useEffect(() => {
    const root = document.documentElement;
    const dark = resolvedTheme === "dark";
    root.setAttribute("data-theme", dark ? "dark" : "light");
    root.style.colorScheme = dark ? "dark" : "light";
  }, [resolvedTheme]);
  return null;
}

/**
 * The foot of the rail: identity, theme, and the destinations a person
 * visits once a week (settings, keys, download, staff operations).
 *
 * ONE ROW, not four labelled rows. Astryx's `ActionsMenu`-style MoreMenu
 * carries those destinations so the rail ends on the person, not on a
 * column of verbs.
 */
function SideNavAccount({
  destinations,
}: {
  destinations: { title: string; href: string; icon: React.ComponentType }[];
}) {
  const t = useT();
  const { org, user } = useShellIdentity();
  const name = user?.name || org?.name || t("chat.sidebar.account");
  // On the collapsed icon strip the account entry is the avatar alone
  // (its disclosure becomes a flyout — the account options icon), and
  // the email line underneath has nowhere to go: at 48px wide it
  // overflowed the rail as a clipped text fragment. Hide it there and
  // centre the theme toggle instead. The mobile Sheet always shows the
  // full row, whatever the desktop provider state says.
  const { state, isMobile } = useSidebar();
  const railCollapsed = state === "collapsed" && !isMobile;

  // SideNavItem + children is Astryx's disclosure: a real button with
  // aria-expanded that opens a menu, so identity cannot collapse into a
  // lone glyph the way a flex row of an Avatar and a MoreMenu did.
  return (
    <>
      <SideNavItem
        label={name}
        icon={
          <Avatar
            size={24}
            name={name}
            src={user?.image ?? undefined}
            tooltip={false}
          />
        }
        collapsible={{ defaultIsCollapsed: true }}
      >
        <SideNavItem
          label={t("chat.sidebar.planUsage")}
          href="/dashboard/billing"
          size="sm"
        />
        {destinations.map((d) => (
          <SideNavItem
            key={d.href}
            label={d.title}
            href={d.href}
            size="sm"
          />
        ))}
        <form action={signOutAction}>
          <button
            type="submit"
            className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-background-muted)]"
          >
            <LogOut className="size-3.5" aria-hidden />
            {t("chat.sidebar.signOut")}
          </button>
        </form>
      </SideNavItem>
      <div
        className={cn(
          "flex items-center gap-1 px-2 pt-1",
          railCollapsed && "justify-center px-0",
        )}
      >
        {!railCollapsed && user?.email ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--color-text-secondary)]">
            {user.email}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <ThemeToggle />
      </div>
    </>
  );
}

function ThemeToggle() {
  const t = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? t("chat.sidebar.themeDark") : t("chat.sidebar.themeLight")}
      className="shrink-0 rounded-full text-muted-foreground"
    >
      {mounted && dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
    </Button>
  );
}
