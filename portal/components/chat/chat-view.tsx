"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Globe,
  Pencil,
  Pin,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Markdown } from "@/components/ai/markdown";
import { Button } from "@/components/ui/button";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Message, MessageActions, MessageContent } from "@/components/ui/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import AIReasoning, { type ReasoningStep } from "@/components/kokonutui/ai-reasoning";
import { Sources, type SourceItem } from "@/components/ai/sources";
import { FeedbackBar } from "@/components/ai/feedback-bar";
import { SystemMessage } from "@/components/ai/system-message";
import { whatsappPlanLink } from "@/lib/whatsapp";
import { ContextMeter } from "@/components/ai/context-meter";
import { Suggestion } from "@/components/ai/suggestion";
import { PromptInput, AttachControl } from "@/components/ai/prompt-input";
import { SpeechInput } from "@/components/ai/speech-input";
import {
  Queue,
  QueueItem,
  QueueItemAction,
  QueueItemActions,
  QueueItemContent,
  QueueItemIndicator,
  QueueList,
} from "@/components/ui/queue";
import {
  AttachmentRow,
  type AttachmentChip,
  formatChars,
  guessKind,
} from "@/components/ai/attachment";
import { ModelPicker, type ModelOption } from "@/components/chat/model-picker";
import { QuotaHint } from "@/components/chat/quota-hint";
import { aliasMeta } from "@/components/chat/aliases";
import { MAX_ATTACHMENTS, MAX_INLINE_IMAGE_BYTES } from "@/lib/chat/attachments";
import { usdPrecise, compact } from "@/lib/dashboard/format";
import { splitPayloads } from "@/lib/chat/sse";
import { previewableBlocks } from "@/lib/chat/artifacts";
import { PreviewPanel } from "@/components/chat/preview-panel";
import { cn } from "@/lib/utils";
import { useLocale, useT } from "@/lib/i18n/client";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  /**
   * The database row id, when it differs from the render `id`.
   *
   * A live turn is created client-side with a `crypto.randomUUID()` so it
   * can render before the server answers; the first SSE frame then carries
   * the real `messageId`. Ratings (0064) must target that row, not the
   * placeholder, so the two are held apart instead of swapping `id` (which
   * would remount the row mid-stream and drop scroll position).
   */
  serverId?: string;
  /** Deliberation, rendered collapsed and never concatenated into `content`. */
  reasoning?: string;
  /** Set once the turn is finished and the ledger has a row for it. */
  finish?: "stop" | "length" | "aborted" | "error";
  /**
   * The server's own stop reason, passed through untouched. `finish` is the
   * view's coarse state; this is why it stopped, which is what tells a
   * truncated answer apart from a complete one.
   */
  finishReason?: string;
  /**
   * Per-turn numbers, from the `usage` frame or the stored row.
   *
   * `inputTokens` is FRESH input, exclusive of the cached prefix, because
   * that is what the quota wall charges. The prompt the model actually read
   * is `inputTokens + cachedTokens`, and on a cached conversation the first
   * is a tiny fraction of the second.
   */
  inputTokens?: number | null;
  cachedTokens?: number | null;
  outputTokens?: number | null;
  costUsd?: number | null;
  latencyMs?: number | null;
  /** Files this turn carried, for the chip row under the bubble. */
  attachments?: { id: string; filename: string; kind: string; chars?: number }[];
  /** Third-party pages this turn consulted, when web search ran. */
  sources?: SourceItem[];
  /**
   * This user's rating of this answer (0064), if any. Seeded on reopen from
   * one query, and `null` on a live turn until the person presses a thumb.
   */
  feedback?: "up" | "down" | null;
}

export interface ChatViewProps {
  /** Every entitled alias, spent ones included, from `getAllowedModels`. */
  options: ModelOption[];
  /** The aliases the server will actually accept right now. */
  allowed: string[];
  /** End of the current quota window, already formatted (Tunis). */
  resetsAt: string | null;
  /** Paid or trial: chat is metered/open per plan. False on free/cut. */
  hasPlan: boolean;
  /** Which wall applies (0066). Drives the footer meter and the empty state. */
  kind?: 'paid' | 'trial' | 'free' | 'cut';
  /** Free tier's daily allowance and today's usage; null on paid/trial. */
  dailyChat?: { used: number; limit: number } | null;
  /** Paid/trial API prompt allowance and spend; null on free/cut. */
  promptLimit?: number | null;
  promptsUsed?: number | null;
  /** Whether this deploy can search the web. */
  searchAvailable?: boolean;
  /** Open this conversation as temporary (no memory, no index, no share). */
  temporary?: boolean;
  /** File the chat under this project when the first send creates it. */
  projectId?: string | null;
  /** Conversation title, for the header. Omitted on a new chat. */
  title?: string | null;
  conversationId?: string;
  /** Prior turns, when reopening a conversation. Read on the server. */
  initialMessages?: ChatMessage[];
}

/**
 * ChatView — the conversation.
 *
 * THE SHAPE (shadcn.io Chat anatomy):
 *
 *   MessageScrollerProvider        owns scroll: anchoring, following, jump
 *   └── MessageScroller
 *       ├── MessageScrollerViewport   the scrollable region ("Messages")
 *       │   └── MessageScrollerContent  the log, aria-busy while streaming
 *       │       └── MessageScrollerItem per turn, anchored on the person's
 *       └── MessageScrollerButton      "jump to latest", inert at the edge
 *
 * The person's turn is a Bubble on `align="end"`; the reply has NO bubble —
 * an answer is a document (headings, lists, tables, code) and boxing it
 * puts a border around every paragraph and narrows it below the width of
 * the composer it was written in.
 *
 * TRANSPORT is `fetch` + `ReadableStream`, not `EventSource`: the latter
 * cannot POST and cannot carry the session. Each frame is `data: <json>\n\n`.
 *
 * THREE STATES ARE LOAD-BEARING:
 *
 *   - STREAMING: the bubble exists and grows, the log is `aria-busy` so a
 *     screen reader is not read every token.
 *   - ABORTED: whatever arrived is kept and marked cut short. Dropping a
 *     half answer the user was reading is data loss; calling it complete is
 *     a lie.
 *   - REFUSED (402): the server's own sentence plus a link to the plan tab.
 *     Never a paywall in front of the composer — the user finds out by
 *     asking, which is the point of auth-first.
 */
/**
 * Shrink an oversized raster image to the inline cap before upload.
 *
 * WHY. The route stores at most MAX_INLINE_IMAGE_BYTES of pixels to
 * re-send (5MB, roughly a 12MP JPEG); anything larger is stored with
 * `pixels_lost` and the model is told a file exists that it cannot see —
 * for a photo attachment that is indistinguishable from the old
 * silently-dropped bug. A phone photo is routinely 4-8MB, so the shrink
 * happens HERE, where the original pixels still exist: decode, cap the
 * longest edge at 2048px (past which the upstream downscales anyway),
 * re-encode JPEG. The result is almost always well under the cap, and
 * the upload limit (20MB) stops being the interesting number for photos.
 *
 * GIF is excluded — canvas flattens animation to one frame. Anything
 * undecodable (HEIC in Chrome) falls back to the untouched file, which
 * the server then refuses with a readable reason on the chip.
 */
/** Local preview URL for an image chip; undefined for everything else. */
function previewUrlFor(file: File): string | undefined {
  return file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
}

function revokeChipPreview(chip: AttachmentChip): void {
  if (chip.previewUrl) URL.revokeObjectURL(chip.previewUrl);
}

async function shrinkImageForUpload(file: File): Promise<File> {
  if (file.size <= MAX_INLINE_IMAGE_BYTES) return file;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // Flatten onto white: JPEG has no alpha, and a transparent PNG of a
    // code screenshot must not come back with black where the UI was.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.8, 0.7]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= MAX_INLINE_IMAGE_BYTES) {
        if (blob.size >= file.size) return file;
        const stem = file.name.replace(/\.[^.]+$/, "");
        return new File([blob], `${stem || "image"}.jpg`, { type: "image/jpeg" });
      }
    }
    return file;
  } finally {
    bitmap.close();
  }
}

export function ChatView({
  options,
  allowed,
  resetsAt,
  hasPlan,
  kind = 'paid',
  dailyChat: initialDailyChat = null,
  promptLimit = null,
  promptsUsed: initialPromptsUsed = null,
  conversationId,
  initialMessages,
  title,
  searchAvailable = false,
  temporary = false,
  projectId = null,
}: ChatViewProps) {
  const t = useT();
  const locale = useLocale();
  const [messages, setMessages] = React.useState<ChatMessage[]>(initialMessages ?? []);
  const [alias, setAlias] = React.useState<string | null>(allowed[0] ?? null);
  const [draft, setDraft] = React.useState<string>("");
  const lastSent = React.useRef<string | null>(null);
  const [streaming, setStreaming] = React.useState(false);
  const [failure, setFailure] = React.useState<{ message: string; paywall: boolean } | null>(null);
  const [chips, setChips] = React.useState<AttachmentChip[]>([]);
  const [webSearch, setWebSearch] = React.useState(false);
  // Deep reads the pages the search found. Independent of the search toggle
  // only in the UI — the server ignores it unless a search runs, so turning
  // it on first and search on second is not a broken state.
  const [deepSearch, setDeepSearch] = React.useState(false);
  const uploading = chips.some((c) => c.status === "uploading");
  // A failed chip blocks send (see the guard in `send`): the file will
  // not ride this turn, and proceeding anyway is how a prompt went out
  // alone while its owner believed the attachment was attached.
  const hasErrorChips = chips.some((c) => c.status === "error");
  const chipsRef = React.useRef(chips);
  chipsRef.current = chips;
  React.useEffect(
    () => () => chipsRef.current.forEach(revokeChipPreview),
    [],
  );

  // The meter starts from the server render and re-reads the wall after each
  // turn, so the count shown is the one the next send will be judged by.
  const [usageNow, setUsageNow] = React.useState({
    dailyChat: initialDailyChat,
    promptsUsed: initialPromptsUsed,
  });
  const { dailyChat, promptsUsed } = usageNow;

  async function refreshUsage() {
    try {
      const res = await fetch("/api/models", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as typeof usageNow;
      setUsageNow({ dailyChat: data.dailyChat, promptsUsed: data.promptsUsed });
    } catch {
      // A meter that cannot refresh keeps its last reading; the send is still gated.
    }
  }

  const abortRef = React.useRef<AbortController | null>(null);
  const activeId = React.useRef<string | null>(conversationId ?? null);

  /**
   * QUEUE. A turn typed while a reply is streaming. The composer used to
   * refuse it outright (`if (streaming) return`), so the sentence was lost
   * unless the person held it in their head until the answer finished.
   *
   * Text only, no attachments: the chips belong to the turn that carried
   * them and are cleared on send, so a queued entry that kept them would
   * attach the previous turn's files to a new question.
   *
   * The ref mirrors the state because the drain reads it from an effect that
   * must not re-run on every keystroke of an unrelated draft.
   */
  const [queued, setQueued] = React.useState<string[]>([]);
  const queueRef = React.useRef<string[]>([]);

  function enqueue(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    queueRef.current = [...queueRef.current, trimmed];
    setQueued(queueRef.current);
  }

  function dropQueued(index: number) {
    queueRef.current = queueRef.current.filter((_, i) => i !== index);
    setQueued(queueRef.current);
  }

  // Editing takes the entry back out and puts it in the composer: two places
  // holding the same sentence is how a person sends it twice.
  function editQueued(index: number) {
    const text = queueRef.current[index];
    if (text === undefined) return;
    dropQueued(index);
    setDraft(text);
  }

  /**
   * REVERT. Rewind the thread to one of the person's own turns: that turn and
   * everything after it disappear, and its text comes back to the composer so
   * they can fix what they actually meant to say.
   *
   * `revertTarget` is the turn waiting in the confirmation dialog — reverting
   * is destructive to the screen (the answer being read vanishes) so it must
   * not fire on a stray click. `reverted` is the last one applied, held so the
   * toast's Undo can put the rows back without a round trip. `null` once the
   * person sends again, because from that point the tail is stale and
   * re-inserting it would put turns after a turn that came later.
   */
  const [revertTarget, setRevertTarget] = React.useState<{
    messageId: string;
    content: string;
    hides: number;
  } | null>(null);
  const [reverting, setReverting] = React.useState(false);
  const reverted = React.useRef<{ batchId: string; tail: ChatMessage[] } | null>(null);
  /**
   * The bar offering to take the last revert back. Held in state because it is
   * RENDERED, not toasted: a toast lands bottom-right, which is exactly where
   * the composer's send button is, so "Your text is back" covered the thing it
   * was talking about. A strip directly above the composer names the action
   * and sits next to what it undoes.
   *
   * It outlives a rewrite of the thread but not the person sending again: once
   * they re-ask, the rewind is the history they chose.
   */
  const [undoOffer, setUndoOffer] = React.useState<{ batchId: string; hides: number } | null>(
    null,
  );

  // ponytail: the reverted text and the undo offer survive a reload in
  // sessionStorage, not in the database — the TAIL cannot, because it is only
  // ever read from the server. Good enough until someone asks for undo after
  // closing the tab, which needs the batch id on the conversation row.
  const revertKey = conversationId ? `revert:${conversationId}` : null;
  React.useEffect(() => {
    if (!revertKey) return;
    const held = window.sessionStorage.getItem(revertKey);
    if (!held) return;
    window.sessionStorage.removeItem(revertKey);
    try {
      const saved = JSON.parse(held) as { draft: string; batchId: string; hides: number };
      setDraft((prev) => prev || saved.draft);
      setUndoOffer({ batchId: saved.batchId, hides: saved.hides });
    } catch {
      // A malformed value is not worth a broken page.
    }
  }, [revertKey]);

  async function applyRevert() {
    const target = revertTarget;
    const id = activeId.current;
    if (!target || !id || reverting) return;
    setReverting(true);
    try {
      const res = await fetch(`/api/chat/conversations/${id}/revert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: target.messageId }),
      });
      if (!res.ok) {
        toast.error(t("chat.view.revertFailed"));
        return;
      }
      const body = (await res.json()) as { batchId: string };

      // The rows stay in the database — they were billed, and the ledger has
      // to agree with the transcript. The server hides them; this mirrors it
      // locally so the screen does not need a reload to show the rewind.
      //
      // The tail is captured from `messages`, NOT inside the state updater:
      // React may run an updater more than once, and writing a ref from in
      // there would be a side effect in the render phase.
      const at = messages.findIndex((m) => m.id === target.messageId);
      if (at >= 0) {
        reverted.current = { batchId: body.batchId, tail: messages.slice(at) };
        setMessages(messages.slice(0, at));
      }
      setDraft(target.content);
      // The dialog confirms, then the screen changes under it — so if the
      // person reloads before sending, the sentence they meant to fix has to
      // still be in the composer rather than gone with the client state.
      if (revertKey) {
        window.sessionStorage.setItem(
          revertKey,
          JSON.stringify({ draft: target.content, batchId: body.batchId, hides: target.hides }),
        );
      }
      setUndoOffer({ batchId: body.batchId, hides: target.hides });
      setRevertTarget(null);
    } catch {
      toast.error(t("chat.view.revertFailed"));
    } finally {
      setReverting(false);
    }
  }

  async function undoRevert(batchId: string) {
    const id = activeId.current;
    if (!id) return;
    const res = await fetch(`/api/chat/conversations/${id}/revert?batchId=${batchId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error(t("chat.view.undoFailed"));
      return;
    }
    // After a reload the tail is not in memory — only the server has it — so
    // re-reading the page is the honest way back.
    const held = reverted.current;
    reverted.current = null;
    if (revertKey) window.sessionStorage.removeItem(revertKey);
    setUndoOffer(null);
    if (held && held.batchId === batchId) {
      setMessages((prev) => [...prev, ...held.tail]);
    } else {
      window.location.reload();
    }
  }

  // Tell the header which conversation is open. The header lives in the
  // layout and cannot be handed a page prop, so this is the same DOM-event
  // channel the sidebar already uses for a newly created conversation.
  React.useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("chat:title", {
        detail: { title: title ?? null, conversationId: conversationId ?? null, temporary },
      }),
    );
  }, [title, conversationId, temporary]);

  const upload = React.useCallback(async (all: File[]) => {
    // Enforce the cap HERE as well as on the server, and say so on a chip.
    //
    // The server refuses a sixth id outright, which would fail the whole
    // turn. Deciding locally means the five that fit still upload and the
    // surplus becomes a dismissible error chip the user can see and clear —
    // silently dropping files is how someone believes they sent a spec
    // sheet that was never attached.
    // `chips` is a dependency of this callback for exactly this read. The
    // cap must be counted against the chips that exist now; a stable
    // callback closing over an older list would let a second drop in the
    // same tick count the first batch as absent and overflow the cap.
    const room = MAX_ATTACHMENTS - chips.filter((c) => c.status !== "error").length;
    const accepted = all.slice(0, Math.max(room, 0));
    const rejected = all.slice(accepted.length);

    if (rejected.length > 0) {
      setChips((prev) => [
        ...prev,
        ...rejected.map((file) => ({
          localId: crypto.randomUUID(),
          status: "error" as const,
          filename: file.name,
          previewUrl: previewUrlFor(file),
          error:
            room <= 0
              ? t("chat.view.tooManyFiles", { max: String(MAX_ATTACHMENTS) })
              : t("chat.view.tooManyFilesOne", { max: String(MAX_ATTACHMENTS) }),
        })),
      ]);
    }

    for (const file of accepted) {
      const localId = crypto.randomUUID();
      setChips((prev) => [
        ...prev,
        {
          localId,
          status: "uploading",
          filename: file.name,
          previewUrl: previewUrlFor(file),
        },
      ]);

      const form = new FormData();
      const outgoing = await shrinkImageForUpload(file);
      form.append("file", outgoing, outgoing.name);

      try {
        const res = await fetch("/api/attachments", { method: "POST", body: form });
        const body = (await res.json().catch(() => null)) as
          | {
              attachment?: { id: string; kind: string; chars: number; truncated: boolean; filename: string };
              error?: { message?: string };
            }
          | null;

        if (!res.ok || !body?.attachment) {
          setChips((prev) =>
            prev.map((c) =>
              c.localId === localId
                ? { ...c, status: "error", error: localize(body?.error?.message) ?? t("chat.view.uploadFailed") }
                : c,
            ),
          );
          continue;
        }

        const a = body.attachment;
        setChips((prev) =>
          prev.map((c) =>
            c.localId === localId
              ? {
                  ...c,
                  status: "ready",
                  id: a.id,
                  kind: a.kind,
                  chars: a.chars,
                  truncated: a.truncated,
                  // The name the person picked, not the shrunk upload's:
                  // a PNG transcoded to JPEG still displays as the PNG
                  // they attached.
                  filename: file.name,
                }
              : c,
          ),
        );
      } catch {
        setChips((prev) =>
          prev.map((c) =>
            c.localId === localId
              ? { ...c, status: "error", error: t("chat.view.uploadUnreachable") }
              : c,
          ),
        );
      }
    }
  }, [chips]);

  async function send(text: string, opts: { regenerate?: boolean } = {}) {
    if (streaming) return;
    const regenerate = opts.regenerate === true && Boolean(activeId.current);
    if (!regenerate && !text.trim()) return;
    // Known-failed attachments block the send until dismissed (the
    // composer disables submit on the same condition). In-flight uploads
    // keep the older deliberate behaviour — dropped from this turn, chip
    // stays for the next — because they may yet land; a failure will not.
    if (!regenerate && chips.some((c) => c.status === "error")) return;
    setFailure(null);

    if (!regenerate) lastSent.current = text;

    // Sending after a revert joins fresh rows behind the truncated head, so
    // the held tail is no longer contiguous with the thread and Undo would
    // splice turns in out of order. The rows stay recoverable server-side;
    // only the one-click undo goes away, which is the honest trade.
    reverted.current = null;
    if (revertKey) window.sessionStorage.removeItem(revertKey);
    setUndoOffer(null);

    // Only READY files ride this turn. An upload still in flight is dropped
    // from the payload rather than blocking the send: the user's sentence is
    // worth more than the file, and the chip stays visible so they can retry
    // it on the next turn. (The composer's submit is deliberately NOT gated
    // on `uploading` for the same reason.)
    const readyFiles = regenerate ? [] : chips.filter((c) => c.status === "ready" && c.id);
    // The sent chips leave the composer the moment the turn goes out, not
    // when the server answers: waiting for the response kept the attachment
    // in the input for the whole round trip, looking like it was never
    // sent. Uploading/error chips were not part of the turn and stay; the
    // ready ones are put back if the request is refused or drops.
    const sentChips = readyFiles;
    if (sentChips.length > 0) {
      const sentLocalIds = new Set(sentChips.map((c) => c.localId));
      setChips((prev) => prev.filter((c) => !sentLocalIds.has(c.localId)));
    }
    const restoreSentChips = () => {
      if (sentChips.length === 0) return;
      setChips((prev) => {
        const present = new Set(prev.map((c) => c.localId));
        return [...sentChips.filter((c) => !present.has(c.localId)), ...prev];
      });
    };
    let accepted = false;
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      attachments: readyFiles.map((c) => ({
        id: c.id as string,
        filename: c.filename,
        kind: c.kind ?? "text",
        chars: c.chars,
      })),
    };
    const assistantId = crypto.randomUUID();
    setMessages((prev) => {
      // A regenerate replaces the answer to the LAST question; appending a
      // second user bubble would show that question twice.
      const base = regenerate
        ? prev.filter((m, i) => !(m.role === "assistant" && i === prev.length - 1))
        : [...prev, userMessage];
      return [...base, { id: assistantId, role: "assistant", content: "" }];
    });
    setStreaming(true);
    // The server counts the message before calling the model; show it now and
    // let the refresh after the turn correct a refused or failed send.
    setUsageNow((u) => ({
      ...u,
      dailyChat: u.dailyChat && { ...u.dailyChat, used: Math.min(u.dailyChat.limit, u.dailyChat.used + 1) },
    }));

    const controller = new AbortController();
    abortRef.current = controller;

    const append = (chunk: string) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + chunk } : m)),
      );
    const appendReasoning = (chunk: string) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, reasoning: (m.reasoning ?? "") + chunk } : m,
        ),
      );
    const patch = (fields: Partial<ChatMessage>) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, ...fields } : m)),
      );

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeId.current,
          // A null alias is still SENT as a real tier, because the point of
          // an enabled composer with no plan is that the server answers 402
          // "choose a plan". Sending null would fail body validation first
          // and the user would get "that message could not be read".
          alias: alias ?? "smart",
          ...(regenerate ? { regenerate: true } : { message: text }),
          ...(readyFiles.length > 0
            ? { attachmentIds: readyFiles.map((c) => c.id as string) }
            : {}),
          ...(webSearch && searchAvailable ? { webSearch: true } : {}),
          ...(webSearch && deepSearch && searchAvailable ? { deepSearch: true } : {}),
          ...(temporary ? { temporary: true } : {}),
          // Only on the turn that creates the row: the server ignores it
          // otherwise, and a stale query string must not re-file an
          // existing chat the user has since moved.
          ...(projectId && !activeId.current ? { projectId } : {}),
        }),
        signal: controller.signal,
      });

      // The error envelope is JSON even though success is SSE, so this
      // branch must run BEFORE any reader is attached.
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        const message =
          localize(body?.error?.message) ??
          (res.status === 402
            ? t("chat.view.errorChoosePlan")
            : t("chat.view.errorServer"));
        setFailure({ message, paywall: res.status === 402 });
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        restoreSentChips();
        return;
      }

      if (!res.body) {
        setFailure({ message: t("chat.view.errorNoBody"), paywall: false });
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        restoreSentChips();
        return;
      }

      // Accepted: the sent files now belong to the turn that just went out;
      // their local previews can be released for good.
      accepted = true;
      sentChips.forEach(revokeChipPreview);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      // The server's terminal reason. Tracked separately from the view's
      // `finish` so the "cut short" marker can distinguish a stop from a
      // truncation instead of overwriting both with "stop".
      let serverFinish: ChatMessage["finish"] | undefined;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // ONE implementation of the framing rule, imported rather than
        // re-derived. This used to be an inline copy — CRLF normalisation,
        // split on a blank line, keep the tail — which made a third place
        // for the chunk-boundary bug that lib/chat/sse.ts exists to hold in
        // one. `remainder` is the partial frame at the end of a read and
        // MUST survive to the next one, or a token is dropped whenever the
        // network cuts mid-frame.
        const { payloads, remainder } = splitPayloads(buffer);
        buffer = remainder;

        for (const payload of payloads) {
          try {
            const event = JSON.parse(payload) as {
              conversationId?: string;
              messageId?: string;
              delta?: string;
              reasoning?: string;
              sources?: SourceItem[];
              error?: { message?: string };
              finish?: ChatMessage["finish"];
              usage?: {
                inputTokens?: number | null;
                cachedTokens?: number;
                outputTokens?: number | null;
                costUsd?: number | null;
              };
            };
            if (event.conversationId) activeId.current = event.conversationId;
            // The real row id for the answer this turn is building. Ratings
            // target it; see `serverId`.
            if (event.messageId) patch({ serverId: event.messageId });
            if (event.error?.message) {
              setFailure({ message: event.error.message, paywall: false });
            }
            if (event.delta) append(event.delta);
            if (event.reasoning) appendReasoning(event.reasoning);
            if (event.sources) patch({ sources: event.sources });
            if (event.usage) {
              patch({
                inputTokens: event.usage.inputTokens ?? null,
                // Absent means "no cache reported", not "zero cached", so
                // it must not overwrite a figure an earlier frame carried.
                ...(event.usage.cachedTokens !== undefined
                  ? { cachedTokens: event.usage.cachedTokens }
                  : {}),
                outputTokens: event.usage.outputTokens ?? null,
                costUsd: event.usage.costUsd ?? null,
              });
            }
            if (event.finish) serverFinish = event.finish;
          } catch {
            // A malformed frame is dropped rather than rendered.
          }
        }
      }

      // The server's reason wins. Hard-coding "stop" here (what this used to
      // do) made a reply cut at the token limit render identically to a
      // finished one, so truncation looked like the model chose to stop
      // mid-word.
      patch({
        finish: serverFinish ?? "stop",
        finishReason: serverFinish === "length" ? "length" : undefined,
      });

      if (activeId.current && !conversationId) {
        window.history.replaceState(null, "", `/chat/${activeId.current}`);
        window.dispatchEvent(new Event("chat:conversation-created"));
        // `replaceState` does not re-render, so anything keyed on the URL
        // (the header's Share control) has to be told the row now exists.
        window.dispatchEvent(
          new CustomEvent("chat:title", {
            detail: { title: title ?? null, conversationId: activeId.current, temporary },
          }),
        );
      }
    } catch (e) {
      if (controller.signal.aborted) patch({ finish: "aborted" });
      else {
        setFailure({
          message: t("chat.view.errorLost"),
          paywall: false,
        });
        patch({ finish: "error" });
      }
      if (!accepted) restoreSentChips();
    } finally {
      abortRef.current = null;
      setStreaming(false);
      void refreshUsage();
    }
  }

  /**
   * The failure banner's way out: ask the last question again.
   *
   * With a conversation id this is a server regenerate — the failed
   * attempt's row is superseded (scoped server-side to THIS turn's
   * answer, so a retry can never retire the previous turn's reply) and
   * the last user turn is re-answered in place, partial text and all.
   *
   * Without one — the very first turn failed before the server named the
   * conversation in a stream event — `send` would coerce regenerate off
   * and append a second copy of the failed bubble. Drop the trailing
   * user bubble and send the text as a fresh turn instead, which is
   * exactly what retyping it in the composer would do, minus the
   * duplicate.
   */
  const retryLast = () => {
    const text = lastSent.current ?? "";
    if (!text.trim() || streaming) return;
    if (activeId.current) {
      void send(text, { regenerate: true });
      return;
    }
    setMessages((prev) =>
      prev.length > 0 && prev[prev.length - 1]?.role === "user"
        ? prev.slice(0, -1)
        : prev,
    );
    void send(text);
  };

  /**
   * The drain. Fires the moment a stream closes, not on a timer, so the next
   * question goes out as soon as the answer that blocked it has landed.
   *
   * The entry is taken off the ref BEFORE `send` runs. `send` sets
   * `streaming`, which re-renders, which would otherwise find the same entry
   * still at the head and send it twice.
   *
   * `failure` is a stop, not a pause. A refused turn (no plan, server down)
   * leaves `streaming` false again, so without this guard the queue would
   * empty itself into a server that keeps refusing — five requests and five
   * error banners for one cause. The rest wait until the person acts.
   */
  React.useEffect(() => {
    if (streaming || failure) return;
    const next = queueRef.current[0];
    if (next === undefined) return;
    queueRef.current = queueRef.current.slice(1);
    setQueued(queueRef.current);
    void send(next);
  }, [streaming, failure]);

  const empty = messages.length === 0;

  // The dialog's "this chat" reading. Summed from the transcript because
  // that is where the numbers already are: a request for it would return a
  // subset of what these turns hold.
  const usage = React.useMemo(
    () =>
      messages.reduce(
        (acc, m) => {
          if (m.role !== "assistant" || !m.outputTokens) return acc;
          return {
            inputTokens: acc.inputTokens + (m.inputTokens ?? 0),
            outputTokens: acc.outputTokens + m.outputTokens,
            costUsd: acc.costUsd + (m.costUsd ?? 0),
            turns: acc.turns + 1,
          };
        },
        { inputTokens: 0, outputTokens: 0, costUsd: 0, turns: 0 },
      ),
    [messages],
  );

  const lastAssistantId =
    [...messages].reverse().find((m) => m.role === "assistant")?.id ?? null;

  /**
   * PREVIEW. Derived from the LAST assistant turn only: an older turn's
   * artifact was already looked at, and re-opening it because a new message
   * arrived would be a panel that keeps reopening on its own.
   *
   * THROTTLED to 150ms (plan §3). Parsing the whole reply on every token
   * would run the fence scanner thousands of times per answer and rebuild
   * the iframe just as often, which destroys scroll position inside the
   * preview. One parse per 150ms is ~7/sec while fast and nothing at all
   * while slow.
   */
  const lastAssistant = React.useMemo(
    () => [...messages].reverse().find((m) => m.role === "assistant") ?? null,
    [messages],
  );
  const [previewText, setPreviewText] = React.useState<string>(lastAssistant?.content ?? "");
  React.useEffect(() => {
    const next = lastAssistant?.content ?? "";
    // Settle immediately when not streaming, so a finished reply never waits
    // out a timer to show its preview.
    if (!streaming) {
      setPreviewText(next);
      return;
    }
    const t = setTimeout(() => setPreviewText(next), 150);
    return () => clearTimeout(t);
  }, [lastAssistant?.content, streaming]);

  const previewBlocks = React.useMemo(() => previewableBlocks(previewText), [previewText]);

  /**
   * Closed by the user, but a NEW block reopens it: the model producing an
   * artifact is the moment the panel is for, and staying shut after that
   * would mean the feature is off by default for anyone who closed it once.
   */
  const [previewClosed, setPreviewClosed] = React.useState(false);
  const firstBlockId = previewBlocks[0]?.id ?? null;
  React.useEffect(() => {
    if (firstBlockId) setPreviewClosed(false);
  }, [firstBlockId]);

  const showPreview = previewBlocks.length > 0 && !previewClosed;

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
    <MessageScrollerProvider
      // Following the stream is the expected behaviour on a live turn, and
      // it releases the moment the reader scrolls away.
      autoScroll
      defaultScrollPosition="last-anchor"
      scrollPreviousItemPeek={64}
      scrollMargin={24}
    >
      <div className="relative flex min-h-0 flex-1 flex-col divide-y divide-border/60 overflow-hidden bg-background">
        {temporary ? (
          <div
            role="status"
            className="flex shrink-0 items-center justify-center gap-2 border-b border-border/60 bg-muted/40 px-4 py-2 text-[12px] text-muted-foreground"
          >
            <Pin className="size-3.5 shrink-0 rotate-45" aria-hidden />
            <span className="min-w-0 text-center">
              {t("chat.view.temporary")}
            </span>
          </div>
        ) : null}

        <MessageScroller>
          <MessageScrollerViewport>
            <MessageScrollerContent busy={streaming}>
              {empty ? (
                // A screen-relative floor on desktop only. On a phone the
                // header, suggestion grid and composer already fill the
                // short viewport; `justify-center` inside a forced floor
                // pushed the greeting to the middle and made the empty
                // transcript scrollable — which is what lit the floating
                // down-arrow over the welcome copy.
                <div className="flex flex-col justify-start sm:min-h-[55svh] sm:justify-center">
                  <h1 className="text-[1.75rem] leading-[1.15] font-semibold tracking-tight text-balance sm:text-[2rem]">
                    {kind === 'cut'
                      ? t("chat.view.pausedTitle")
                      : hasPlan
                        ? t("chat.view.workingTitle")
                        : t("chat.view.welcomeTitle")}
                  </h1>
                  <p className="mt-3 max-w-[54ch] text-[15.5px] leading-relaxed text-muted-foreground">
                    {kind === 'cut' ? (
                      t("chat.view.pausedBody")
                    ) : hasPlan ? (
                      <>
                        {t("chat.view.onModel", {
                          model: alias ? aliasMeta(alias).label : t("chat.view.yourPlanModel"),
                        })}
                      </>
                    ) : (
                      <>
                        {t("chat.view.freeTierLead")}{" "}
                        <span className="font-medium text-foreground">
                          {t("chat.view.freeTierStrong")}
                        </span>{" "}
                        — {t("chat.view.freeTierBody", {
                          limit: String(dailyChat?.limit ?? 30),
                        })}
                      </>
                    )}
                  </p>
                </div>
              ) : (
                messages.map((m, i) => (
                  <MessageScrollerItem
                    key={m.id}
                    messageId={m.id}
                    // The person's turn is the anchor: each question settles
                    // near the top and its answer streams into the room
                    // below, so the reader starts at the first line instead
                    // of chasing the bottom.
                    scrollAnchor={m.role === "user"}
                  >
                    <Turn
                      message={m}
                      streaming={streaming && m.id === lastAssistantId}
                      canRegenerate={
                        !streaming && m.id === lastAssistantId && m.content.length > 0
                      }
                      onRegenerate={() => void send(lastSent.current ?? "", { regenerate: true })}
                      // Only the person's turns rewind, only while nothing is
                      // in flight, and only when there is something after
                      // them to hide — reverting the newest turn would be a
                      // no-op that still cleared the composer.
                      onRevert={
                        !streaming &&
                        m.role === "user" &&
                        i < messages.length - 1 &&
                        !temporary
                          ? () =>
                              setRevertTarget({
                                messageId: m.id,
                                content: m.content,
                                hides: messages.length - i,
                              })
                          : undefined
                      }
                    />
                  </MessageScrollerItem>
                ))
              )}

              {failure ? (
                <SystemMessage
                  // New and needs attention, so it announces once. `error`
                  // when the server refused (a reason), `warning` when the
                  // connection dropped (retryable) — the paywall keeps the
                  // stronger tone because it is a decision, not a glitch.
                  role="alert"
                  variant={failure.paywall ? "error" : "warning"}
                  title={failure.paywall ? t("chat.view.choosePlanTitle") : undefined}
                  action={
                    failure.paywall
                      ? { kind: "link", href: whatsappPlanLink(), label: t("chat.view.messageWhatsapp") }
                      : // A refusal has no retry worth offering (402 again);
                        // every other failure is one click from re-asking
                        // the last question. Hidden mid-stream, where the
                        // partial answer is still arriving.
                        !streaming
                        ? { kind: "button", onClick: retryLast, label: t("chat.view.regenerate") }
                        : undefined
                  }
                >
                  {localize(failure.message)}
                </SystemMessage>
              ) : null}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          {/* Hidden on the empty screen: there is nothing to scroll toward,
              and any overflow there comes from the composer column. */}
          {empty ? null : <MessageScrollerButton />}
        </MessageScroller>

        <div className="grid shrink-0 gap-3 pt-3 sm:gap-4 sm:pt-5">
          {/* The suggestion row is for a conversation that has not started.
              Showing it mid-thread competes with the composer and pushes the
              input down the page for no gain. */}
          {empty ? (
            <Suggestion
              suggestions={SUGGESTIONS.map((_, i) => t(`chat.view.suggestion${i + 1}`))}
              onPick={(text) => setDraft(text)}
            />
          ) : null}

          {/* The revert receipt. Above the composer rather than in a toast
              (bottom-right is where the send button is), and dismissible so
              it never becomes permanent furniture. */}
          {undoOffer ? (
            // Wrapped, not inset: this strip and the queue below are the only
            // two children of the composer column that carry no padding of
            // their own, so they ran edge-to-edge between a suggestion row and
            // a composer that are both inset by 20px. The wrapper gives them
            // the same `px-5 / max-w-3xl` pair the field uses.
            <div className="px-5">
              <div
                role="status"
                className="mx-auto flex w-full max-w-3xl items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-[13px] text-muted-foreground"
              >
                <Undo2 className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  {t(
                    undoOffer.hides === 1 ? "chat.view.revertedOne" : "chat.view.revertedMany",
                    { count: String(undoOffer.hides) },
                  )}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void undoRevert(undoOffer.batchId)}
                  className="shrink-0 px-2 font-medium"
                >
                  {t("chat.view.undo")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setUndoOffer(null)}
                  aria-label={t("chat.view.dismiss")}
                  className="shrink-0"
                >
                  <X className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
          ) : null}

          {/* Waiting turns, above the composer they came from. Rendered only
              when something is waiting: an empty queue box is furniture that
              costs a row of the transcript for no information. */}
          {queued.length > 0 ? (
            // Same wrapper as the undo strip: the Queue primitive is a bare
            // bordered box, so without an inset it spanned the full column
            // while the field under it sat on a 20px gutter.
            <div className="px-5">
              <Queue className="mx-auto w-full max-w-3xl">
                <div className="flex items-center justify-between px-1 text-[12px] font-medium text-muted-foreground">
                  <span>
                    {t(
                      queued.length === 1 ? "chat.view.waitingOne" : "chat.view.waitingMany",
                      { count: String(queued.length) },
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      queueRef.current = [];
                      setQueued([]);
                    }}
                    className="px-2 text-[12px]"
                  >
                    {t("chat.view.clear")}
                  </Button>
                </div>
                <QueueList>
                  {queued.map((text, index) => (
                    <QueueItem key={`${index}-${text.slice(0, 24)}`}>
                      <div className="flex items-start gap-2.5">
                        <QueueItemIndicator />
                        <QueueItemContent>{text}</QueueItemContent>
                        <QueueItemActions>
                          <QueueItemAction
                            onClick={() => editQueued(index)}
                            aria-label={t("chat.view.editMessage")}
                            title={t("chat.view.edit")}
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </QueueItemAction>
                          <QueueItemAction
                            onClick={() => dropQueued(index)}
                            aria-label={t("chat.view.removeQueue")}
                            title={t("chat.view.remove")}
                          >
                            <X className="size-3.5" aria-hidden />
                          </QueueItemAction>
                        </QueueItemActions>
                      </div>
                    </QueueItem>
                  ))}
                </QueueList>
              </Queue>
            </div>
          ) : null}

          <PromptInput
            disabled={hasErrorChips}
            onSend={send}
            onStop={() => abortRef.current?.abort()}
            onQueue={enqueue}
            dictate={
              <SpeechInput
                disabled={uploading}
                onTranscript={(text) => {
                  // Appended, never submitted: recognition ends a phrase on
                  // every pause, and sending there would fire a turn each
                  // time the speaker drew breath.
                  setDraft((prev) => (prev ? `${prev} ${text}` : text));
                }}
              />
            }
            onAttach={upload}
            streaming={streaming}
            draft={draft}
            onDraftChange={setDraft}
            placeholder={
              kind === 'cut'
                ? t("chat.view.placeholderPaused")
                : hasPlan
                  ? t("chat.view.placeholderPaid")
                  : t("chat.view.placeholderFree")
            }
            busy={uploading}
            attach={
              <AttachControl
                onAdd={upload}
                disabled={streaming}
                // Error chips are not real attachments, so they must not
                // occupy a slot against the cap.
                count={chips.filter((c) => c.status !== "error").length}
                max={MAX_ATTACHMENTS}
              />
            }
            attachments={
              chips.length > 0 ? (
                <AttachmentRow
                  chips={chips}
                  onRemove={(localId) =>
                    setChips((prev) => {
                      const gone = prev.find((c) => c.localId === localId);
                      if (gone) revokeChipPreview(gone);
                      return prev.filter((c) => c.localId !== localId);
                    })
                  }
                />
              ) : null
            }
            tools={
              <>
                {searchAvailable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setWebSearch((on) => !on)}
                    aria-pressed={webSearch}
                    title={
                      webSearch ? t("chat.view.searchOn") : t("chat.view.searchOff")
                    }
                    className={cn(
                      "h-8 shrink-0 gap-1.5 rounded-full px-3 text-[12px] font-medium sm:px-2.5",
                      webSearch
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <Globe className="size-3.5" aria-hidden />
                    {t("chat.view.search")}
                  </Button>
                )}
                {/* Only offered once search is on: a deep search with nothing
                    to search is a switch that does nothing. */}
                {searchAvailable && webSearch && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setDeepSearch((on) => !on)}
                    aria-pressed={deepSearch}
                    title={
                      deepSearch ? t("chat.view.deepOn") : t("chat.view.deepOff")
                    }
                    className={cn(
                      "h-8 shrink-0 gap-1.5 rounded-full px-3 text-[12px] font-medium sm:px-2.5",
                      deepSearch
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <BookOpen className="size-3.5" aria-hidden />
                    {t("chat.view.deep")}
                  </Button>
                )}
                <ModelPicker
                  options={options}
                  value={alias}
                  onChange={setAlias}
                  disabled={streaming}
                />
                {/* The reset time lives in the meter's tooltip rather than as
                    its own "· resets 5 Nov, 00:00" string: it is the second
                    half of one fact, and as a separate line it was the widest
                    item in the footer. */}
                <QuotaHint
                  option={options.find((o) => o.alias === (alias ?? options[0]?.alias))}
                  resetsAt={resetsAt}
                  usage={usage}
                  kind={kind}
                  dailyChat={dailyChat}
                  promptLimit={promptLimit}
                  promptsUsed={promptsUsed}
                />
              </>
            }
          />

          {/* A sibling of the composer, never a row inside it: the input owns
              one border and one filled control, and a caption between them
              would read as part of the field.

              `foreground/70`, not `muted-foreground`: the muted token is tuned
              for 13-14px body copy, and at 12px on white it measures 3.5:1 —
              under the 4.5:1 floor for small text.

              `-mt-2` rather than `-mt-1`: PromptInput carries its own bottom
              safe-area padding, and the old value left the caption optically
              glued to the field's rounded edge once the radius grew. */}
          <p className="-mt-2 text-center text-[12px] leading-relaxed text-foreground/70">
            {t("chat.view.disclaimer")}
          </p>
        </div>

        {/* Confirmation, because the visible effect is a chunk of the
            conversation disappearing. It states the COUNT rather than a
            vague "later messages": the person is about to lose an answer
            they may still be reading, and "3 messages" is what makes them
            check first. `destructive` is deliberately absent — nothing is
            deleted, and the toast's Undo puts it straight back. */}
        <Dialog
          open={revertTarget !== null}
          onOpenChange={(open) => {
            if (!open && !reverting) setRevertTarget(null);
          }}
        >
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{t("chat.view.revertTitle")}</DialogTitle>
              <DialogDescription>
                {revertTarget
                  ? t(
                      revertTarget.hides === 1
                        ? "chat.view.revertDescOne"
                        : "chat.view.revertDescMany",
                      { count: String(revertTarget.hides) },
                    )
                  : null}
              </DialogDescription>
            </DialogHeader>
            {revertTarget ? (
              <p className="line-clamp-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
                {revertTarget.content}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setRevertTarget(null)}
                disabled={reverting}
              >
                {t("chat.view.cancel")}
              </Button>
              <Button onClick={() => void applyRevert()} disabled={reverting}>
                {reverting ? t("chat.view.reverting") : t("chat.view.revert")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MessageScrollerProvider>
      {showPreview ? (
        <PreviewPanel
          blocks={previewBlocks}
          streaming={streaming}
          onClose={() => setPreviewClosed(true)}
          onFixWithClaude={(message) => {
            // Plan §0: the error becomes the next message. "Fix this" with
            // the actual error text is the difference between a report and
            // a retry, and it is the one artifact-panel feature worth having
            // on day one.
            setDraft(t("chat.view.fixPrompt", { message }));
          }}
          className="hidden w-[min(46%,42rem)] shrink-0 lg:flex"
        />
      ) : null}
    </div>
  );
}

/** Starter prompts. Fill the composer; they do not send. */
const SUGGESTIONS = [1, 2, 3, 4, 5, 6];

/**
 * Turn — one message, in the shape its role calls for.
 *
 * The user's turn is a filled Bubble, right-aligned, with its attachments
 * underneath so the message stays the primary object. The assistant's turn
 * is unbubbled markdown with a Sources panel above and actions below.
 */
function Turn({
  message,
  streaming,
  onRegenerate,
  canRegenerate,
  onRevert,
}: {
  message: ChatMessage;
  streaming: boolean;
  onRegenerate: () => void;
  canRegenerate: boolean;
  /** Absent when this turn cannot be rewound to — see the caller. */
  onRevert?: () => void;
}) {
  const t = useT();
  if (message.role === "user") {
    return (
      <Message align="end">
        {/* `w-full` is load-bearing, not tidying. `Message` is
            `items-end`, so a shrink-to-fit content box made the Bubble's
            `max-w-[95%]` resolve against its own max-content width — a
            circular basis. The visible result was a one-word message
            ("hey") wrapping its last letter onto a second line, and an
            unbreakable URL sizing the bubble to 778px inside a 736px
            column. */}
        <MessageContent className="flex w-full flex-col items-end gap-2">
          <Bubble variant="muted">
            <BubbleContent>{message.content}</BubbleContent>
          </Bubble>
          {message.attachments && message.attachments.length > 0 && (
            <ul
              className="flex max-w-[95%] flex-wrap justify-end gap-2"
              aria-label={t("chat.view.attachedFiles")}
            >
              {message.attachments.map((file) => (
                <li
                  key={file.id}
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[12px] text-muted-foreground"
                >
                  <span className="max-w-[200px] truncate">{file.filename}</span>
                  {file.chars !== undefined && file.chars > 0 ? (
                    <span className="tabular-nums opacity-70">{formatChars(file.chars)}</span>
                  ) : (
                    <span className="opacity-70">{guessKind(file.kind ?? file.filename)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {/* The rewind lives on the PERSON'S turn, not on the answer.
              "Revert to here" means "this question was the wrong one", so
              the control belongs where the question is — and it keeps the
              answer's toolbar (Copy, Regenerate, cost) meaning exactly what
              it says. */}
          {onRevert ? (
            <MessageActions className="justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRevert}
                className="gap-1.5 px-2"
              >
                <Undo2 className="size-3.5" aria-hidden />
                {t("chat.view.revertToHere")}
              </Button>
            </MessageActions>
          ) : null}
        </MessageContent>
      </Message>
    );
  }

  // The thinking indicator lives while the stream is open and the answer
  // has not started — INCLUDING when the model is reasoning (heavy tasks
  // stream deliberation first). Hiding it once reasoning arrived is exactly
  // the "no indicator" bug: the Kokonut header (spark + shimmer + elapsed
  // seconds) must stay up until the first answer token lands, and it covers
  // the wait BEFORE any reasoning text exists too (empty step list).
  const thinking = streaming && message.content === "";
  // Truncation is its own state: the model hit the ceiling rather than
  // choosing to stop. Reporting both as "Stopped" would tell the user to
  // scroll when there is nothing below.
  const truncated = message.finishReason === "length";
  const cut = message.finish === "aborted" || message.finish === "error";

  return (
    <Message align="start">
      <MessageContent>
        {/* ONE SPACING AUTHORITY for the answer's stacked blocks.
            Sources and Reasoning carry `mb-4` of their own (they are used
            standalone elsewhere), so spacing them here as well produced
            16px in one gap and 0px in the next — the Sources pill sat flush
            under the thinking header. A gap column plus `mb-0` at the call
            site gives every block the same rhythm instead of whichever
            component happened to have a margin. */}
        <div className="flex flex-col gap-4">
        <>
            {message.sources && message.sources.length > 0 ? (
              <Sources sources={message.sources} className="mb-0" />
            ) : null}

            {thinking || message.reasoning ? (
              // Kokonut AI Reasoning (shadcn registry) is the ONLY thinking
              // surface now — the old orb/skeleton Loader is gone. It mounts
              // the moment the turn starts: with no reasoning text yet the
              // step list is empty and only the header shows (spark glyph,
              // shimmer "Thinking", elapsed seconds). As deliberation
              // streams in it becomes the live thought step; once the first
              // answer token lands (`thinking` goes false) the chain folds
              // to "Thought for Ns". No `answer` prop — the reply below is
              // ours (Streamdown markdown) and must not be duplicated inside
              // the component, whose answer slot is for plain-text renderers.
              // History rows mount folded.
              <AIReasoning
                steps={
                  message.reasoning
                    ? [
                        {
                          id: `${message.id}-reasoning`,
                          kind: "thought",
                          text: message.reasoning,
                        },
                      ] satisfies ReasoningStep[]
                    : []
                }
                streaming={thinking}
                className="mb-0 max-w-none"
              />
            ) : null}

            {message.content ? (
              // Markdown, not `dangerouslySetInnerHTML`. Streamdown is built
              // for half-arrived markdown (an unterminated fence does not
              // flash as text) and hardens HTML, so raw model output is
              // dropped rather than injected. `Markdown` also supplies the
              // plugins core does not bundle — KaTeX for maths, mermaid for
              // diagrams — and themes a diagram to match the app.
              <Markdown streaming={streaming} sources={message.sources}>
                {message.content}
              </Markdown>
            ) : null}

            {/* `text-warning` is a FILL, not ink: at 11px on the canvas it
                measures 2.5:1 in light mode. The amber stays on the icon,
                the sentence is foreground — the same rule as
                components/docs/docs-codex.tsx. */}
            {truncated && !streaming ? (
              <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-foreground/85">
                <AlertCircle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
                {t("chat.view.truncated")}
              </p>
            ) : null}
          </>
        </div>

        <MessageActions>
          {cut ? (
            <span>
              {message.finish === "aborted" ? t("chat.view.stopped") : t("chat.view.interrupted")}
            </span>
          ) : null}
          {message.outputTokens ? (
            <span className="tabular">
              {t("chat.view.tokensInOut", {
                input: compact((message.inputTokens ?? 0) + (message.cachedTokens ?? 0)),
                output: compact(message.outputTokens),
              })}
            </span>
          ) : null}
          {/* How full this conversation's window is. Kept on the answer, not
              the composer, so it cannot be read as the plan's remaining
              budget — QuotaHint owns that and counts a different thing. */}
          {message.inputTokens ? (
            <ContextMeter
              promptTokens={message.inputTokens}
              cachedTokens={message.cachedTokens}
            />
          ) : null}
          {/* The gateway's own USD cost, not what the plan charges: the plan
              is priced in DT and its meter counts blended tokens, so this
              number is a metering detail rather than a price. Labelled so it
              cannot be read as the dinar figure the rest of the product
              quotes. */}
          {typeof message.costUsd === "number" && message.costUsd > 0 ? (
            <span className="tabular" title={t("chat.view.gatewayCostTitle")}>
              {usdPrecise(message.costUsd)}
            </span>
          ) : null}
          {message.content && !streaming ? (
            <>
              <CopyButton text={message.content} />
              {/* A rating is a per-turn action, so it lives in the same row
                  as Copy. It is offered on EVERY finished answer, not just
                  the last: a thumbs-down on the wrong answer three turns
                  back is exactly the signal an operator needs, and the
                  seeded `feedback` from the server is per-message for the
                  same reason. `streaming` here is only true for the turn
                  actually arriving, so a mid-stream row shows no thumbs. */}
              <FeedbackBar
                messageId={message.serverId ?? message.id}
                initial={message.feedback ?? null}
              />
              {/* Regenerate, unlike rating, IS last-turn-only: it re-asks
                  the last question. A disabled Regenerate on every message
                  is a column of dead buttons that says the feature is
                  broken. */}
              {canRegenerate ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onRegenerate}
                  className="gap-1.5 px-2"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  {t("chat.view.regenerate")}
                </Button>
              ) : null}
            </>
          ) : null}
        </MessageActions>
      </MessageContent>
    </Message>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useT();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {});
      }}
      className="gap-1.5 px-2"
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? t("chat.view.copied") : t("chat.view.copy")}
    </Button>
  );
}
