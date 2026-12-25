"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { Plus, PushPin, Quotes, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  SettingsFooter,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section";
import { ErrorState } from "@/components/dashboard/states";
import { useApi, apiSend } from "@/lib/api/use-api";
import { relativeTime } from "@/lib/dashboard/format";
import { MAX_ABOUT, MAX_STYLE } from "@/lib/chat/instruction-limits";
import { cn } from "@/lib/utils";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * Memory — what the model knows about you (audit #4).
 *
 * THE VIEWER IS THE FEATURE, not a settings afterthought. A memory system
 * whose facts a user cannot read and delete is a liability, so this panel
 * ships with the extraction job rather than after it: every fact is listed,
 * every fact has its own delete, and the wipe-everything control is a real
 * button rather than a support request.
 *
 * "FORGET EVERYTHING" IS A DIALOG, NOT `window.confirm`. It was the only
 * destructive action in the product using a browser popup while key
 * revocation and account deletion both used the house `Dialog` — so the one
 * action that wipes every fact you have ever taught it looked like a
 * different, older product. A dialog can also state the count before you
 * commit, which `confirm()` cannot.
 */
interface MemoryRow {
  id: string;
  content: string;
  category: string;
  pinned: boolean;
  createdAt: string;
}

export function MemoryPanel() {
  const t = useT();
  const locale = useLocale();
  const { data, loading, error, reload } = useApi<{ memories: MemoryRow[] }>(
    "/api/chat/memories",
  );
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirmWipe, setConfirmWipe] = React.useState(false);
  const [wiping, setWiping] = React.useState(false);

  const memories = data?.memories ?? [];
  const pinned = memories.filter((m) => m.pinned).length;

  async function add() {
    const content = draft.trim();
    if (!content || busy) return;
    setBusy(true);
    const res = await apiSend<{ memory: MemoryRow }>("/api/chat/memories", {
      method: "POST",
      body: { content },
    });
    setBusy(false);
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    setDraft("");
    reload();
  }

  async function remove(id: string) {
    // Remove locally first: this is the one control that must feel instant,
    // and the row's absence IS the confirmation.
    const res = await apiSend(`/api/chat/memories/${id}`, { method: "DELETE" });
    if ("error" in res) {
      toast.error(localize(res.error.message));
      reload();
      return;
    }
    reload();
  }

  async function togglePin(memory: MemoryRow) {
    const res = await apiSend(`/api/chat/memories/${memory.id}`, {
      method: "PATCH",
      body: { pinned: !memory.pinned },
    });
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    reload();
  }

  async function forgetAll() {
    setWiping(true);
    const res = await apiSend("/api/chat/memories", { method: "DELETE" });
    setWiping(false);
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    toast.success(t("chat.memory.cleared"));
    setConfirmWipe(false);
    reload();
  }

  return (
    <>
      <SettingsSection
        id="memory"
        title={t("chat.memory.title")}
        description={t("chat.memory.description")}
        footer={
          memories.length > 0 ? (
            <SettingsFooter
              status={
                pinned > 0
                  ? t(
                      memories.length === 1
                        ? "chat.memory.factsPinnedOne"
                        : "chat.memory.factsPinnedMany",
                      { count: String(memories.length), pinned: String(pinned) },
                    )
                  : t(
                      memories.length === 1 ? "chat.memory.factsOne" : "chat.memory.factsMany",
                      { count: String(memories.length) },
                    )
              }
            >
              <Button
                variant="outline"
                onClick={() => setConfirmWipe(true)}
                disabled={wiping}
              >
                {t("chat.memory.forgetAll")}
              </Button>
            </SettingsFooter>
          ) : undefined
        }
      >
        <div className="grid gap-2 px-5 py-5 sm:px-6">
          <label htmlFor="memory-draft" className="text-sm font-medium text-foreground">
            {t("chat.memory.addLabel")}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="memory-draft"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void add();
              }}
              placeholder={t("chat.memory.addPlaceholder")}
              maxLength={500}
              className="min-w-0 flex-1"
            />
            <Button onClick={add} disabled={!draft.trim() || busy}>
              <Plus className="size-4" aria-hidden />
              {t("chat.memory.add")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("chat.memory.addHint")}
          </p>
        </div>

        {loading && memories.length === 0 ? (
          <div
            className="grid gap-1.5 border-t border-border px-5 py-4 sm:px-6"
            aria-busy="true"
          >
            <span className="sr-only">{t("chat.memory.loading")}</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/50" />
            ))}
          </div>
        ) : null}

        {error ? (
          <div className="border-t border-border px-5 py-4 sm:px-6">
            <p role="alert" className="text-xs text-destructive">
              {localize(error.message)}
            </p>
          </div>
        ) : null}

        {!loading && !error && memories.length === 0 ? (
          <div className="grid justify-items-center gap-2 border-t border-border px-5 py-10 text-center sm:px-6">
            <span
              className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground"
              aria-hidden
            >
              <Quotes className="size-5" />
            </span>
            <p className="text-sm font-medium text-foreground">{t("chat.memory.emptyTitle")}</p>
            <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
              {t("chat.memory.emptyBody")}
            </p>
          </div>
        ) : null}

        {memories.length > 0 ? (
          <ul className="grid border-t border-border">
            {memories.map((memory) => (
              <li
                key={memory.id}
                className="group flex items-start gap-3 border-b border-border px-5 py-3 last:border-b-0 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-relaxed text-foreground">{memory.content}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {memory.category !== "general" ? (
                      <Badge variant="outline" className="h-4 px-1.5 text-[11px] capitalize">
                        {memory.category}
                      </Badge>
                    ) : null}
                    {memory.pinned ? (
                      <Badge variant="secondary" className="h-4 px-1.5 text-[11px]">
                        <PushPin className="size-2.5" weight="fill" aria-hidden />
                        {t("chat.memory.pinned")}
                      </Badge>
                    ) : null}
                    <time
                      dateTime={memory.createdAt}
                      className="text-[11px] text-muted-foreground"
                    >
                      {relativeTime(memory.createdAt, locale)}
                    </time>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => togglePin(memory)}
                  className={cn(
                    "shrink-0",
                    memory.pinned ? "text-foreground" : "text-muted-foreground",
                  )}
                  aria-label={
                    memory.pinned ? t("chat.memory.unpinAria") : t("chat.memory.pinAria")
                  }
                  title={
                    memory.pinned ? t("chat.memory.pinnedTitle") : t("chat.memory.pinTitle")
                  }
                >
                  {/* One shape, weight as state: a crossed-out pin on an
                      unpinned row reads as the action "unpin", which is the
                      opposite of what the button does. */}
                  <PushPin
                    className="size-4"
                    weight={memory.pinned ? "fill" : "regular"}
                    aria-hidden
                  />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => remove(memory.id)}
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={t("chat.memory.deleteAria")}
                >
                  <Trash className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </SettingsSection>

      <Dialog open={confirmWipe} onOpenChange={setConfirmWipe}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chat.memory.forgetTitle")}</DialogTitle>
            <DialogDescription>
              {t(
                memories.length === 1
                  ? "chat.memory.forgetDescOne"
                  : "chat.memory.forgetDescMany",
                { count: String(memories.length) },
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">{t("chat.memory.keep")}</Button>} />
            <Button variant="destructive" disabled={wiping} onClick={() => void forgetAll()}>
              {wiping ? t("chat.memory.deleting") : t("chat.memory.deleteEvery")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Custom instructions — the "about me / how to respond" pair (audit #13).
 *
 * Two fields, saved explicitly rather than on every keystroke: this text is
 * prepended to every turn, so a half-typed sentence becoming the permanent
 * system prompt is a real (and silent) degradation of every answer.
 */
export function InstructionsPanel() {
  const t = useT();
  const locale = useLocale();
  const { data, loading, error, reload } = useApi<{
    instructions: { aboutUser: string; responseStyle: string; updatedAt: string | null };
  }>("/api/chat/instructions");

  const [about, setAbout] = React.useState("");
  const [style, setStyle] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const loaded = React.useRef(false);

  React.useEffect(() => {
    if (!data || loaded.current) return;
    setAbout(data.instructions.aboutUser);
    setStyle(data.instructions.responseStyle);
    loaded.current = true;
  }, [data]);

  const dirty =
    data !== null &&
    (about !== data.instructions.aboutUser || style !== data.instructions.responseStyle);

  async function save() {
    setSaving(true);
    const res = await apiSend("/api/chat/instructions", {
      method: "PUT",
      body: { aboutUser: about, responseStyle: style },
    });
    setSaving(false);
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    toast.success(t("chat.instructions.saved"));
    loaded.current = false;
    reload();
  }

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  return (
    <SettingsSection
      id="instructions"
      title={t("chat.instructions.title")}
      description={t("chat.instructions.description")}
      footer={
        <SettingsFooter
          status={
            loading
              ? t("chat.instructions.loading")
              : data?.instructions.updatedAt
                ? t("chat.instructions.savedAt", {
                    when: relativeTime(data.instructions.updatedAt, locale),
                  })
                : t("chat.instructions.notSet")
          }
        >
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? t("chat.instructions.saving") : t("chat.instructions.save")}
          </Button>
        </SettingsFooter>
      }
    >
      <SettingsRow
        label={t("chat.instructions.aboutYou")}
        htmlFor="about-user"
        align="start"
        hint={t("chat.instructions.aboutHint", {
          count: String(about.length),
          max: String(MAX_ABOUT),
        })}
      >
        <Textarea
          id="about-user"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          rows={4}
          maxLength={MAX_ABOUT}
          placeholder={t("chat.instructions.aboutPlaceholder")}
        />
      </SettingsRow>

      <SettingsRow
        label={t("chat.instructions.respond")}
        htmlFor="response-style"
        align="start"
        hint={t("chat.instructions.respondHint", {
          count: String(style.length),
          max: String(MAX_STYLE),
        })}
      >
        <Textarea
          id="response-style"
          value={style}
          onChange={(e) => setStyle(e.target.value)}
          rows={3}
          maxLength={MAX_STYLE}
          placeholder={t("chat.instructions.respondPlaceholder")}
        />
      </SettingsRow>
    </SettingsSection>
  );
}
