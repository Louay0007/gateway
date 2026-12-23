"use client";

import * as React from "react";
import {
  Brain,
  Plus,
  PushPin,
  Quotes,
  Sparkle,
  Trash,
} from "@phosphor-icons/react";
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
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import {
  SettingsFooter,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section";
import { useApi, apiSend } from "@/lib/api/use-api";
import { relativeTime } from "@/lib/dashboard/format";
import { MAX_ABOUT, MAX_STYLE } from "@/lib/chat/instruction-limits";
import { cn } from "@/lib/utils";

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
      toast.error(res.error.message);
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
      toast.error(res.error.message);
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
      toast.error(res.error.message);
      return;
    }
    reload();
  }

  async function forgetAll() {
    setWiping(true);
    const res = await apiSend("/api/chat/memories", { method: "DELETE" });
    setWiping(false);
    if ("error" in res) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Memory cleared.");
    setConfirmWipe(false);
    reload();
  }

  return (
    <>
      <SettingsSection
        id="memory"
        icon={<Brain />}
        title="Memory"
        description="Facts the model keeps between conversations. Everything here is visible and deletable — nothing is remembered that you cannot read."
        footer={
          memories.length > 0 ? (
            <SettingsFooter
              status={
                pinned > 0
                  ? `${memories.length} fact${memories.length === 1 ? "" : "s"}, ${pinned} pinned past pruning.`
                  : `${memories.length} fact${memories.length === 1 ? "" : "s"} remembered.`
              }
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmWipe(true)}
                disabled={wiping}
              >
                Forget everything
              </Button>
            </SettingsFooter>
          ) : undefined
        }
      >
        <div className="grid gap-2 px-5 py-5 sm:px-6">
          <label htmlFor="memory-draft" className="text-sm font-medium text-foreground">
            Add something to remember
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <InputGroup className="h-8 min-w-0 flex-1 flex-row items-center rounded-lg">
              <Input
                id="memory-draft"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void add();
                }}
                placeholder="e.g. “Prefers TypeScript over JavaScript”"
                maxLength={500}
                className="h-7 border-0 bg-transparent px-2.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
              />
              <InputGroupAddon align="end" className="shrink-0 pr-2.5 pb-0">
                <span className="text-xs tabular-nums text-muted-foreground" aria-hidden>
                  {draft.length}/500
                </span>
              </InputGroupAddon>
            </InputGroup>
            <Button size="sm" onClick={add} disabled={!draft.trim() || busy}>
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Facts are also picked up from your conversations. Up to 500 characters each.
          </p>
        </div>

        {loading && memories.length === 0 ? (
          <div
            className="grid gap-1.5 border-t border-border px-5 py-4 sm:px-6"
            aria-busy="true"
          >
            <span className="sr-only">Loading memories…</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/50" />
            ))}
          </div>
        ) : null}

        {error ? (
          <div className="border-t border-border px-5 py-4 sm:px-6">
            <p role="alert" className="text-xs text-destructive">
              {error.message}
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
            <p className="text-sm font-medium text-foreground">Nothing remembered yet</p>
            <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
              Facts are picked up from your conversations as you work. Anything the
              model knows about you will be listed here, with a delete beside it.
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
                        Pinned
                      </Badge>
                    ) : null}
                    <time
                      dateTime={memory.createdAt}
                      className="text-[11px] text-muted-foreground"
                    >
                      {relativeTime(memory.createdAt)}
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
                  aria-label={memory.pinned ? "Unpin this memory" : "Pin this memory"}
                  title={memory.pinned ? "Pinned — survives pruning" : "Pin — survives pruning"}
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
                  aria-label="Delete this memory"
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
            <DialogTitle>Forget everything?</DialogTitle>
            <DialogDescription>
              All {memories.length} remembered fact{memories.length === 1 ? "" : "s"} will
              be deleted. The model stops knowing them from your next message, and they
              cannot be restored. Your conversations are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline">Keep them</Button>} />
            <Button variant="destructive" disabled={wiping} onClick={() => void forgetAll()}>
              {wiping ? "Deleting…" : "Delete every fact"}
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
  const { data, loading, reload } = useApi<{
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
      toast.error(res.error.message);
      return;
    }
    toast.success("Instructions saved.");
    loaded.current = false;
    reload();
  }

  return (
    <SettingsSection
      id="instructions"
      icon={<Sparkle />}
      title="Custom instructions"
      description="Applied to every conversation, before any per-chat setting. This is who you are and how you want answers — not a generation parameter, so a chat cannot override it."
      footer={
        <SettingsFooter
          status={
            loading
              ? "Loading…"
              : data?.instructions.updatedAt
                ? `Saved ${relativeTime(data.instructions.updatedAt)}.`
                : "Not set yet."
          }
        >
          <Button size="sm" onClick={save} disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save instructions"}
          </Button>
        </SettingsFooter>
      }
    >
      <SettingsRow
        label="About you"
        htmlFor="about-user"
        align="start"
        hint={`${about.length} of ${MAX_ABOUT} characters. Up to a paragraph — the model reads it on every turn.`}
      >
        <Textarea
          id="about-user"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          rows={4}
          maxLength={MAX_ABOUT}
          placeholder="I am a backend engineer working in Go and TypeScript. I prefer direct answers over hedging."
        />
      </SettingsRow>

      <SettingsRow
        label="How it should respond"
        htmlFor="response-style"
        align="start"
        hint={`${style.length} of ${MAX_STYLE} characters. Tone, language and format belong here.`}
      >
        <Textarea
          id="response-style"
          value={style}
          onChange={(e) => setStyle(e.target.value)}
          rows={3}
          maxLength={MAX_STYLE}
          placeholder="Answer in French. Be concise. Show code before explanation."
        />
      </SettingsRow>
    </SettingsSection>
  );
}
