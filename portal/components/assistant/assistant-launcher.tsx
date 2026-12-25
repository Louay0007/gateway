"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUp, Square, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Message, MessageContent } from "@/components/ui/message";
import { Markdown } from "@/components/ai/markdown";
import { Loader } from "@/components/ui/loader";
import { drainFrames, parseFrame } from "@/lib/playground/parse";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/whatsapp";
import { useT } from "@/lib/i18n/client";

/**
 * The Zaino assistant — a floating dot on the marketing site.
 *
 * MOUNTED ONCE, IN `app/(marketing)/layout.tsx`. That is the whole scoping
 * rule: it covers the brochure (landing, pricing, FAQ, docs, contact …) and
 * excludes the product, auth, checkout, share links and admin by construction,
 * with no pathname check to get wrong.
 *
 * WHY IT IS NOT `ChatView`. That component owns the signed-in product: it
 * fetches conversations, attachments, quota and share state, and renders
 * preview/feedback/revert. None of that exists for a stranger. What IS shared
 * is every presentational primitive — the scroller, bubbles, Markdown, the
 * loader — so the widget looks like the product without borrowing its data
 * plumbing.
 *
 * NOTHING IS PERSISTED. A reload starts a fresh greeting. The transcript lives
 * in this component's state and is sent with each turn; that is the entire
 * memory an anonymous visitor gets, and it is deliberately the minimum.
 *
 * NO `toast()`. The marketing layout mounts no <Toaster>, so a toast here would
 * silently no-op — every failure is rendered in the transcript instead.
 */

interface Turn {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export function AssistantLauncher() {
  const t = useT();
  const greeting = React.useMemo<Turn>(
    () => ({ id: "greeting", role: "assistant", content: t("mkt.assistant.greeting") }),
    [t],
  );
  const [open, setOpen] = React.useState(false);
  const [turns, setTurns] = React.useState<Turn[]>([greeting]);
  const [draft, setDraft] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  /** The answer arriving right now, so only it renders as live. */
  const [liveAnswerId, setLiveAnswerId] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const empty = turns.length <= 1;

  async function send(text: string) {
    const question = text.trim();
    if (!question || streaming) return;

    setFailed(null);
    setDraft("");

    const userTurn: Turn = { id: crypto.randomUUID(), role: "user", content: question };
    const answerId = crypto.randomUUID();
    // The history the model sees excludes the local greeting — it is UI copy,
    // not something the assistant said out loud.
    const history = [...turns, userTurn].filter((t) => t.id !== "greeting");

    setTurns((prev) => [
      ...prev,
      userTurn,
      { id: answerId, role: "assistant", content: "" },
    ]);
    setStreaming(true);
    setLiveAnswerId(answerId);

    const controller = new AbortController();
    abortRef.current = controller;

    const append = (chunk: string) =>
      setTurns((prev) =>
        prev.map((t) => (t.id === answerId ? { ...t, content: t.content + chunk } : t)),
      );

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map((t) => ({ role: t.role, content: t.content })) }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setFailed(
          localize(body?.error?.message) ?? t("mkt.assistant.errorServer"),
        );
        setTurns((prev) => prev.filter((t) => t.id !== answerId));
        return;
      }
      if (!res.body) {
        setFailed(t("mkt.assistant.errorNoBody"));
        setTurns((prev) => prev.filter((t) => t.id !== answerId));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // One framing rule for the whole product: the same drain the playground
        // uses, whose remainder survives a chunk boundary. Re-deriving it here
        // is how a token gets dropped mid-answer.
        const { payloads, rest } = drainFrames(buffer);
        buffer = rest;

        for (const payload of payloads) {
          const event = parseFrame(payload);
          if (!event) continue;
          if (event.kind === "delta") append(event.text);
          if (event.kind === "error") setFailed(event.message);
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setFailed(t("mkt.assistant.errorConnection"));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
      setLiveAnswerId(null);
    }
  }

  return (
    <>
      {/* THE DOT. A Button, never a native one: the design-system test
          enforces the shared primitive, and it brings focus/disabled/aria
          with it. Hidden while the panel is open so one control is visible at
          a time. `z-40` sits below the sticky nav (z-50) on purpose. */}
      <Button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("mkt.assistant.openAria")}
        aria-expanded={open}
        className={cn(
          // DESKTOP IS 76px, phone 60px. The old 56px chip was the size of a
          // toolbar button, which is too small for a face; a launcher is a
          // destination, not a control, and needs the weight of one. `p-0`
          // because the image owns the whole circle.
          "fixed right-6 bottom-6 z-40 size-[76px] overflow-hidden rounded-full p-0 shadow-xl",
          // WHITE SURFACE, BOTH THEMES. The mascot is a near-black cartoon on a
          // transparent field; on a dark chip half of it vanishes and on the
          // accent it looks like a stain. On white it reads as the brand mark.
          "bg-white ring-1 ring-black/10 hover:brightness-[1.03]",
          "max-sm:right-4 max-sm:bottom-4 max-sm:size-[60px]",
          "transition-transform duration-150 hover:scale-[1.04] active:scale-95",
          open && "pointer-events-none opacity-0",
        )}
      >
        {/* The mascot, not an icon: it is the product's own face, and it is
            what a visitor recognises from the brand. Decorative — the button's
            aria-label carries the meaning.

            `size-full object-contain` at 1:1, with NO scale-up. The asset is
            generated so the whole mark sits inside the inscribed circle with
            6% air (verified: zero opaque pixels outside that circle), which is
            the only way it can never be clipped by `rounded-full` +
            `overflow-hidden`. An earlier `scale-125` was fighting that clip and
            cut the antenna and both shoulders. */}
        <Image
          src="/logo/assistant-mascot.png"
          alt=""
          aria-hidden
          width={76}
          height={76}
          className="size-full object-contain"
          priority={false}
        />
      </Button>

      <Dialog open={open} onOpenChange={setOpen} modal="trap-focus">
        {/* NOT <DialogContent>: that wrapper always paints the Backdrop, and a
            launcher must not dim the pricing page the visitor is reading.
            `modal="trap-focus"` is what makes a bare popup usable — focus is
            trapped and Escape closes, but the page behind still scrolls. */}
        <DialogPrimitive.Portal>
          <DialogPrimitive.Popup
          className={cn(
            // Not the centred dialog: a bottom-right card on desktop and a
            // full-width sheet on a phone, which is where a chat belongs.
            "fixed inset-x-0 bottom-0 z-50 flex max-w-none translate-x-0 translate-y-0 flex-col gap-0",
            // A POPUP DOES NOT INHERIT THE WRAPPER'S SURFACE. `DialogContent`
            // carries `bg-popover … p-4`; a bare `Dialog.Popup` carries nothing,
            // so without this the pricing page shows THROUGH the card (measured:
            // transparent, text bleeding behind the greeting). One opaque
            // surface, a ring instead of a border, and a shadow to lift it off
            // the page it floats over.
            "bg-popover text-popover-foreground ring-1 ring-foreground/10 shadow-2xl",
            "h-[min(640px,88dvh)] grid overflow-hidden rounded-t-2xl rounded-b-none p-0",
            "sm:inset-x-auto sm:right-5 sm:bottom-5 sm:left-auto sm:h-[min(600px,80dvh)] sm:w-[380px]",
            "sm:rounded-2xl",
            // Base UI's popup is a 2-row grid, and the middle child (the
            // provider) rendered NOTHING in row 1 — that empty row was the
            // stray band under the header. Three explicit rows: header auto,
            // transcript 1fr, composer auto. `minmax(0,1fr)` is what lets the
            // scroller shrink instead of pushing the composer out of the card.
            "grid-rows-[auto_minmax(0,1fr)_auto]",
          )}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Image
                src="/logo/assistant-mascot.png"
                alt=""
                aria-hidden
                width={32}
                height={32}
                className="size-8 shrink-0 object-contain"
              />
              <div className="min-w-0">
              <DialogTitle className="text-[14px] font-medium leading-tight">
                {t("mkt.assistant.title")}
              </DialogTitle>
              <p className="truncate text-[11.5px] leading-tight text-muted-foreground">
                {t("mkt.assistant.subtitle")}
              </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setOpen(false)}
              aria-label={t("mkt.assistant.closeAria")}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </div>

          <MessageScrollerProvider
            autoScroll
            defaultScrollPosition="end"
            scrollPreviousItemPeek={24}
            scrollMargin={12}
          >
            {/* The provider renders a Fragment, so its parts land in SEPARATE
                grid rows — which is why the transcript sat in the 1fr row and
                the scroll button in the composer's. This one wrapper puts the
                whole scroller in a single, bounded cell. */}
            <div className="flex min-h-0 flex-col">
            <MessageScroller className="h-full min-h-0">
              <MessageScrollerViewport>
                <MessageScrollerContent busy={streaming} className="gap-5 px-4 py-4">
                  {turns.map((turn) => {
                    // Only the answer arriving right now is "live": the
                    // greeting and older turns render settled, so Markdown does
                    // not animate text that is not changing.
                    const isLive = streaming && turn.id === liveAnswerId;
                    return (
                    <MessageScrollerItem key={turn.id} messageId={turn.id}>
                      {turn.role === "user" ? (
                        <Message align="end">
                          <MessageContent className="flex w-full flex-col items-end">
                            <Bubble variant="muted">
                              <BubbleContent>{turn.content}</BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      ) : (
                        <Message align="start">
                          <MessageContent>
                            {turn.content ? (
                              <Markdown streaming={isLive}>{turn.content}</Markdown>
                            ) : isLive ? (
                              <Loader label={t("mkt.assistant.thinking")} />
                            ) : null}
                          </MessageContent>
                        </Message>
                      )}
                    </MessageScrollerItem>
                    );
                  })}

                  {failed ? (
                    <p
                      role="alert"
                      className="rounded-lg border border-destructive/30 bg-destructive/[0.05] px-3 py-2 text-[13px] leading-relaxed text-foreground"
                    >
                      {localize(failed)}
                    </p>
                  ) : null}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
            </div>

          </MessageScrollerProvider>

          {/* Safe-area inset: on a notched phone the sheet reaches the bottom
              edge, and without this the composer sits under the home indicator
              — the same rule PromptInput follows. */}
          <div className="shrink-0 border-t border-border/70 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            <MessageComposer
              draft={draft}
              onDraftChange={setDraft}
              onSend={send}
              streaming={streaming}
              onStop={() => abortRef.current?.abort()}
            />
            <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-muted-foreground">
              {empty ? `${t("mkt.assistant.hint")} ` : null}
              {t("mkt.assistant.needPerson")}{" "}
              <Link
                href={whatsappLink(t("mkt.assistant.whatsappMessage"))}
                target="_blank"
                rel="noreferrer noopener"
                className="font-medium text-foreground underline underline-offset-2"
              >
                {t("mkt.assistant.whatsapp", { number: WHATSAPP_DISPLAY })}
              </Link>
            </p>
          </div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </Dialog>
    </>
  );
}

/**
 * The composer. Not `PromptInput`: that component owns the product's queue,
 * attachment tray and drag-drop, none of which apply to a brochure. This is the
 * same shape at a smaller scale — one field, one send, Enter to send, Shift+Enter
 * for a newline, IME excluded.
 */
function MessageComposer({
  draft,
  onDraftChange,
  onSend,
  streaming,
  onStop,
}: {
  draft: string;
  onDraftChange: (v: string) => void;
  onSend: (v: string) => void;
  streaming: boolean;
  onStop: () => void;
}) {
  const t = useT();
  const composing = React.useRef(false);
  const canSend = draft.trim().length > 0 && !streaming;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSend(draft);
      }}
      className="flex items-end gap-2 rounded-xl border border-input bg-background px-2 py-1.5"
    >
      <label htmlFor="assistant-input" className="sr-only">
        {t("mkt.assistant.askLabel")}
      </label>
      <textarea
        id="assistant-input"
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey) return;
          // A Japanese or Chinese candidate confirmed with Enter must not send.
          if (e.nativeEvent.isComposing || composing.current) return;
          e.preventDefault();
          if (canSend) onSend(draft);
        }}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={() => (composing.current = false)}
        rows={1}
        placeholder={t("mkt.assistant.placeholder")}
        // 16px on touch: Safari zooms the page under that and never zooms back.
        className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1 py-1.5 text-base outline-none placeholder:text-muted-foreground sm:text-[14px]"
      />
      {streaming ? (
        <Button
          type="button"
          size="icon-sm"
          onClick={onStop}
          aria-label={t("mkt.assistant.stopAria")}
          className="shrink-0 rounded-full"
        >
          <Square className="size-3.5 fill-current" aria-hidden />
        </Button>
      ) : (
        <Button
          type="submit"
          size="icon-sm"
          disabled={!canSend}
          aria-label={t("mkt.assistant.sendAria")}
          className="shrink-0 rounded-full"
        >
          <ArrowUp className="size-4" aria-hidden />
        </Button>
      )}
    </form>
  );
}
