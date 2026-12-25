"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FolderPlus, Folder, MoreHorizontal, Pencil, Trash2, Check, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiSend } from "@/lib/api/use-api";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/ui/sidebar";
import type { ProjectRow } from "@/components/chat/use-projects";
import { useT } from "@/lib/i18n/client";

/**
 * Projects — folders with their own instructions.
 *
 * A project is an OPTIONAL context layer, not a container you must choose,
 * so a user who never makes one sees nothing different.
 *
 * SELECTION IS REAL. The previous version accepted an `onSelect` prop that
 * the sidebar never passed, so every click called `onSelect?.(…)` on
 * `undefined` and nothing happened — the whole feature was unclickable. The
 * selection now lives in the sidebar and drives a conversation filter.
 *
 * Instructions are edited inline: they are two fields that apply to every
 * turn in the folder, and a route for two fields is a place people stop
 * going.
 */
export function ProjectList({
  projects,
  loading,
  reload,
  selectedId,
  onSelect,
}: {
  projects: ProjectRow[];
  loading: boolean;
  reload: () => void;
  /** The project currently filtering the conversation list, or null. */
  selectedId: string | null;
  onSelect: (projectId: string | null) => void;
}) {
  const t = useT();
  const router = useRouter();
  // Hidden on the collapsed desktop icon strip (see ConversationList);
  // always visible in the mobile Sheet, where provider state is stale.
  const { state, isMobile } = useSidebar();
  const railCollapsed = state === "collapsed" && !isMobile;
  const [creating, setCreating] = React.useState(false);
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [instructions, setInstructions] = React.useState("");

  async function create() {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    const res = await apiSend<{ project: ProjectRow }>("/api/chat/projects", {
      method: "POST",
      body: { name: trimmed },
    });
    setBusy(false);
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    setName("");
    setCreating(false);
    reload();
  }

  async function archive(project: ProjectRow) {
    // The chats are NOT deleted; the archive unparents them, so they
    // reappear at the top level. Saying so is what makes this safe to press.
    if (
      !window.confirm(
        t("chat.projects.archiveConfirm", {
          name: project.name,
          count: String(project.conversationCount),
        }),
      )
    ) {
      return;
    }
    const res = await apiSend(`/api/chat/projects/${project.id}`, { method: "DELETE" });
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    if (selectedId === project.id) onSelect(null);
    reload();
  }

  async function saveInstructions(id: string) {
    const res = await apiSend(`/api/chat/projects/${id}`, {
      method: "PATCH",
      body: { instructions },
    });
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    setEditing(null);
    reload();
  }

  // A heading over nothing is the thing to avoid, but a first project still
  // has to be reachable — so an empty rail offers one quiet row instead of a
  // "Projects" section with no projects in it.
  if (!creating && !loading && projects.length === 0) {
    return (
      <div className={cn("px-2.5 pt-1.5", railCollapsed && "hidden")}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setCreating(true)}
          className="w-full justify-start gap-2.5 rounded-lg text-[13.5px] text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
        >
          <FolderPlus className="size-4 shrink-0" />
          {t("chat.projects.newProject")}
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("px-2.5", railCollapsed && "hidden")}>
      <div className="flex items-center justify-between px-2 pt-4 pb-1.5">
        <h3 className="text-[11.5px] font-medium tracking-[0.01em] text-muted-foreground/70">{t("chat.projects.projects")}</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => setCreating((v) => !v)}
          className="size-auto p-1.5 text-muted-foreground sm:p-0.5"
          aria-label={t("chat.projects.newProject")}
          title={t("chat.projects.newProject")}
        >
          <FolderPlus className="size-3.5" />
        </Button>
      </div>

      {creating && (
        <div className="flex gap-1 pb-1">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") create();
              if (e.key === "Escape") {
                setCreating(false);
                setName("");
              }
            }}
            placeholder={t("chat.projects.projectName")}
            maxLength={80}
            aria-label={t("chat.projects.projectName")}
            className="h-7 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-ring/60"
          />
          <Button
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={create}
            disabled={!name.trim() || busy}
          >
            {t("chat.projects.add")}
          </Button>
        </div>
      )}

      {loading && projects.length === 0 && (
        <div className="h-7 animate-pulse rounded-md bg-muted/50" aria-busy="true" />
      )}

      {projects.length > 0 && (
        <ul className="space-y-1">
          {projects.map((project) => {
            const active = selectedId === project.id;
            const isEditing = editing === project.id;

            if (isEditing) {
              return (
                <li key={project.id} className="flex flex-col gap-1 py-0.5">
                  <textarea
                    autoFocus
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    rows={3}
                    aria-label={t("chat.projects.instructionsFor", { name: project.name })}
                    placeholder={t("chat.projects.instructionsPlaceholder")}
                    className="w-full resize-none rounded-md border border-border bg-background px-2 py-1 text-xs outline-none focus:border-ring/60"
                  />
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setEditing(null)}
                      aria-label={t("chat.projects.cancel")}
                      className="size-auto p-1 text-muted-foreground"
                    >
                      <X className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void saveInstructions(project.id)}
                      aria-label={t("chat.projects.saveInstructions")}
                      className="size-auto p-1 text-muted-foreground"
                    >
                      <Check className="size-3.5" />
                    </Button>
                  </div>
                </li>
              );
            }

            return (
              <li key={project.id} className="group/row relative">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onSelect(active ? null : project.id)}
                  aria-pressed={active}
                  className={cn(
                    "h-10 w-full justify-start gap-2.5 rounded-lg px-2.5 pr-9 text-left text-[13.5px] transition-colors",
                    active
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                  )}
                >
                  <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{project.name}</span>
                  {project.conversationCount > 0 && (
                    <span className="ml-auto shrink-0 text-[12px] text-muted-foreground/60 tabular-nums">
                      {project.conversationCount}
                    </span>
                  )}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={cn(
                      "absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-md sm:size-6",
                      // Same rule as the conversation rows: no hover exists
                      // on a phone, so the menu must not be hover-only.
                      "text-muted-foreground transition-opacity md:opacity-0",
                      "group-hover/row:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:opacity-100 focus-visible:outline-none",
                      "data-open:opacity-100 data-open:bg-sidebar-accent",
                    )}
                    aria-label={t("chat.projects.actionsFor", { name: project.name })}
                  >
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="right" className="w-52">
                    <DropdownMenuItem
                      onClick={() => {
                        setEditing(project.id);
                        setInstructions(project.instructions ?? "");
                      }}
                    >
                      <Pencil />
                      {t("chat.projects.instructions")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push(`/chat?project=${project.id}`)}>
                      <Folder />
                      {t("chat.projects.newChatHere")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => void archive(project)}>
                      <Trash2 />
                      {t("chat.projects.archive")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
