"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, FolderInput, Pencil, Pin, PinOff, Trash2 } from "lucide-react";

import { useApi, apiSend } from "@/lib/api/use-api";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { SideNavItem } from "@astryxdesign/core/SideNav";
import {
  SidebarGroup,
  SidebarGroupContent,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import type { ProjectRow } from "@/components/chat/use-projects";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export interface ConversationListItem {
  id: string;
  title: string;
  lastMessageAt: string | null;
  pinnedAt: string | null;
  projectId: string | null;
}

/**
 * ConversationList — the sidebar's scroll area.
 *
 * GROUPED BY RECENCY, TITLED, NO ICONS. ChatGPT's rail is the reference: a
 * conversation row is its name, and nothing else. The per-row square glyph
 * this replaces was identical on every row, so it carried no information
 * while spending the one column the title needed — every title was cut
 * short by an icon that said "this is a chat" forty times. Pinned rows keep
 * a small pin because that state is real and per-row.
 *
 * ONE MENU, NOT FOUR BUTTONS. Pin, rename, move and delete used to be four
 * absolutely-positioned buttons at hardcoded `right-[5.75rem]`-style
 * offsets, which only lined up at one font size and put a delete target
 * 4px from a rename target. They are one `⋯` menu now.
 *
 * FILTERED BY PROJECT. `projectId` narrows the list to one folder; null
 * shows everything. The filter is a prop because ProjectList owns the
 * selection.
 *
 * DELETE ASKS FIRST — it is destructive and unundoable.
 */
export function ConversationList({
  projectId = null,
  projects = [],
  onMoved,
}: {
  projectId?: string | null;
  projects?: ProjectRow[];
  onMoved?: () => void;
} = {}) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  // The desktop rail collapses to Astryx's icon strip, which has no room
  // for a title list — hide it there. The `!isMobile` half matters: inside
  // the mobile Sheet the provider state still says "collapsed" from the
  // desktop visit, and the drawer must show the full list regardless.
  const { state, isMobile } = useSidebar();
  const railCollapsed = state === "collapsed" && !isMobile;
  const { data, loading, reload } = useApi<{ conversations: ConversationListItem[] }>(
    "/api/chat/conversations",
  );

  const groups = React.useMemo(() => {
    const all = data?.conversations ?? [];
    const rows = projectId ? all.filter((c) => c.projectId === projectId) : all;
    const buckets: ConversationListItem[][] = [[], [], [], [], []];
    for (const c of rows) buckets[bucketOf(c.lastMessageAt)]!.push(c);
    return buckets;
  }, [data, projectId]);

  // A new conversation is created by the first send on /chat, in a sibling
  // component. The list lives in the layout and is not re-rendered either,
  // so it is told by event rather than by polling.
  React.useEffect(() => {
    const onCreated = () => reload();
    window.addEventListener("chat:conversation-created", onCreated);
    return () => window.removeEventListener("chat:conversation-created", onCreated);
  }, [reload]);

  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");

  const remove = React.useCallback(
    async (id: string, title: string) => {
      if (!window.confirm(t("chat.list.deleteConfirm", { title }))) return;
      const res = await apiSend(`/api/chat/conversations/${id}`, { method: "DELETE" });
      if ("error" in res) return;
      reload();
      if (pathname === `/chat/${id}`) router.push("/chat");
    },
    [pathname, reload, router, t],
  );

  const patch = React.useCallback(
    async (id: string, body: Record<string, unknown>) => {
      const res = await apiSend(`/api/chat/conversations/${id}`, { method: "PATCH", body });
      if ("error" in res) return false;
      reload();
      return true;
    },
    [reload],
  );

  const move = React.useCallback(
    async (id: string, nextProjectId: string | null) => {
      const res = await apiSend(`/api/chat/conversations/${id}/project`, {
        method: "PUT",
        body: { projectId: nextProjectId },
      });
      if ("error" in res) return;
      reload();
      onMoved?.();
    },
    [reload, onMoved],
  );

  const saveTitle = React.useCallback(
    async (id: string) => {
      const title = draft.trim();
      if (!title) return setEditing(null);
      const ok = await patch(id, { title });
      if (ok) setEditing(null);
    },
    [draft, patch],
  );

  const empty = groups.every((g) => g.length === 0);

  return (
    <SidebarGroup
      className={cn("min-h-0 flex-1 p-0", railCollapsed && "hidden")}
    >
      <SidebarGroupContent className="chat-scroll min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        {loading ? (
          <div className="grid gap-1.5 pt-1.5 px-0.5" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-md bg-sidebar-accent/50"
                style={{ animationDelay: `${i * 70}ms` }}
              />
            ))}
          </div>
        ) : empty ? (
          <p className="px-2 py-3 text-[13px] leading-relaxed text-muted-foreground/70">
            {projectId ? t("chat.list.emptyProject") : t("chat.list.emptyAll")}
          </p>
        ) : (
          groups.map((rows, bucket) =>
            rows.length === 0 ? null : (
              <section key={bucket} className="pt-5 first:pt-3">
                <h3 className="px-2.5 pb-2 text-[11.5px] font-medium tracking-[0.01em] text-muted-foreground/70">
                  {t(BUCKET_KEYS[bucket]!)}
                </h3>
                <ul className="grid gap-1">
                  {rows.map((c) => {
                    if (editing === c.id) {
                      return (
                        <li key={c.id}>
                          <form
                            className="flex items-center gap-1 px-0.5 py-0.5"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void saveTitle(c.id);
                            }}
                          >
                            <input
                              autoFocus
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") setEditing(null);
                              }}
                              maxLength={120}
                              aria-label={t("chat.list.titleAria")}
                              className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-base outline-none focus-visible:border-ring sm:h-7 sm:text-[13px]"
                            />
                            <Button
                              type="submit"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={t("chat.list.saveTitle")}
                              className="size-auto p-1.5 text-muted-foreground sm:p-1"
                            >
                              <Check />
                            </Button>
                          </form>
                        </li>
                      );
                    }

                    const pinned = Boolean(c.pinnedAt);
                    const active = pathname === `/chat/${c.id}`;

                    return (
                      <li key={c.id}>
                        {/* An Astryx row: the nav landmark styling,
                            aria-current on the open chat, and an `actions`
                            slot that stays in the tab order and reveals on
                            hover/focus (Astryx handles the coarse-pointer
                            case, which the old absolutely-positioned button
                            had to re-derive). The menu itself is the app's —
                            the items below are unchanged. */}
                        <SideNavItem
                          label={c.title}
                          href={`/chat/${c.id}`}
                          isSelected={active}
                          endContent={
                            pinned ? (
                              <Pin
                                className="size-3.5 shrink-0 text-[var(--color-text-secondary)]"
                                aria-label={t("chat.list.pinned")}
                              />
                            ) : null
                          }
                          actions={
                            <MoreMenu
                              size="sm"
                              label={t("chat.list.actionsFor", { title: c.title })}
                              placement="below"
                              alignment="end"
                              items={[
                                {
                                  label: pinned ? t("chat.list.unpin") : t("chat.list.pin"),
                                  icon: pinned ? <PinOff /> : <Pin />,
                                  onClick: () => void patch(c.id, { pinned: !pinned }),
                                },
                                {
                                  label: t("chat.list.rename"),
                                  icon: <Pencil />,
                                  onClick: () => {
                                    setEditing(c.id);
                                    setDraft(c.title);
                                  },
                                },
                                ...(projects.length > 0
                                  ? [
                                      { type: "divider" as const },
                                      ...projects.map((p) => ({
                                        id: p.id,
                                        label: p.name,
                                        icon: <FolderInput />,
                                        isDisabled: p.id === c.projectId,
                                        endContent:
                                          p.id === c.projectId ? (
                                            <Check className="size-3.5" />
                                          ) : null,
                                        onClick: () => void move(c.id, p.id),
                                      })),
                                      ...(c.projectId
                                        ? [
                                            {
                                              label: t("chat.list.removeFromProject"),
                                              onClick: () => void move(c.id, null),
                                            },
                                          ]
                                        : []),
                                    ]
                                  : []),
                                { type: "divider" as const },
                                {
                                  label: t("chat.list.delete"),
                                  icon: <Trash2 />,
                                  variant: "destructive" as const,
                                  onClick: () => void remove(c.id, c.title),
                                },
                              ]}
                            />
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
          )
        )}
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

const BUCKET_KEYS = [
  "chat.list.today",
  "chat.list.yesterday",
  "chat.list.prev7",
  "chat.list.prev30",
  "chat.list.older",
] as const;

/**
 * Which heading a conversation belongs under, by calendar day rather than
 * elapsed hours — 23:50 last night is "Yesterday", not "Today".
 *
 * `Date.UTC` on the local Y/M/D triple is the DST-safe way to subtract two
 * dates: dividing raw timestamps loses or gains an hour twice a year and
 * would file a chat under the wrong heading for one day.
 */
function bucketOf(iso: string | null): number {
  if (!iso) return 4;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return 4;
  const day = (d: Date) =>
    Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  const diff = day(new Date()) - day(then);
  if (diff <= 0) return 0;
  if (diff === 1) return 1;
  if (diff <= 7) return 2;
  if (diff <= 30) return 3;
  return 4;
}
