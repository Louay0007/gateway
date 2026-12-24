"use client"

import * as React from "react"
import { cn } from "cn"
import { ArrowUp, Plus, Square } from "lucide-react"
import { InputGroup, InputGroupTextarea } from "@/components/ui/input-group"
import { ACCEPT_ATTRIBUTE, MAX_ATTACHMENTS } from "@/lib/chat/attachments"
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

/**
 * The growth ceiling, in px, and the ONE place it is written.
 *
 * It used to be two numbers: `12 * 24` in the autosize effect and
 * `max-h-48` (192px) in the textarea's class list. The effect therefore
 * grew the field past the point where CSS clipped it, so the last ~4 lines
 * of a pasted stack trace were inside the box but outside the visible
 * area — a scrollbar that looked broken and a caret that ran off the edge.
 * 260px is 10 lines at the composer's 26px line height.
 */
const MAX_COMPOSER_HEIGHT_PX = 260;

/**
 * Prompt Input — the composer.
 *
 * ONE BORDER, ONE SEND. The field is a single rounded surface: the textarea
 * occupies the top, attachments sit between, and a footer row holds the
 * tools on the left and exactly one submit on the right. The border belongs
 * to the GROUP, never to the textarea or the rows inside it, which is what
 * makes it read as one control instead of a box with a toolbar bolted to
 * its edge.
 *
 * THE SUBMIT IS THE ONLY FILLED CONTROL. Everything else in the footer is
 * quiet (ghost buttons, muted text). A composer with two competing primary
 * actions is the specific failure this replaces: a filled attach button on
 * the left read as a second send, so the important control stopped being
 * findable by shape.
 *
 * ENTER SENDS, SHIFT+ENTER BREAKS, IME IS EXCLUDED. Composing Japanese and
 * pressing Enter to accept a candidate must not fire a send; `isComposing`
 * plus the composition handlers are what prevent it.
 *
 * STOP IS THE SAME BUTTON, morphing in place. While a stream is open a
 * second send is impossible, so the primary action becomes the only other
 * thing the user can want.
 */
export function PromptInput({
  onSend,
  onStop,
  onAttach,
  onQueue,
  streaming,
  disabled,
  placeholder,
  tools,
  attach,
  dictate,
  attachments,
  draft,
  onDraftChange,
  busy,
  className,
}: {
  onSend: (text: string) => void
  onStop: () => void
  /**
   * Holds a message typed while a reply is still streaming. Absent means the
   * composer is read-only mid-stream, which is what it used to be.
   */
  onQueue?: (text: string) => void
  /** Files pasted from the clipboard, routed to the same intake as a drop. */
  onAttach?: (files: File[]) => void
  streaming: boolean
  disabled?: boolean
  placeholder?: string
  tools?: React.ReactNode
  /** The quiet "+" affordance. Rendered as a ghost control, never filled. */
  attach?: React.ReactNode
  /**
   * Dictation. Sits beside Send rather than in the tools row: that row
   * scrolls sideways on a phone, and a mic that scrolls out of reach is not
   * a control the user can find.
   */
  dictate?: React.ReactNode
  attachments?: React.ReactNode
  draft?: string
  onDraftChange?: (text: string) => void
  /**
   * An upload is in flight. Shows a quiet status line; deliberately does NOT
   * disable submit. The server drops ids it cannot resolve and the chip
   * stays visible, so holding the typed sentence hostage helps nobody.
   */
  busy?: boolean
  className?: string
}) {
  const t = useT()
  const [internal, setInternal] = React.useState("")
  const value = draft ?? internal
  // The last value emitted by typing/submitting from inside this component.
  // Anything else that changes `draft` is an EXTERNAL seed (revert, queued
  // edit, restored draft) and is the only case that may move the caret.
  const selfEdit = React.useRef<string | null>(null)
  const setValue = (next: string) => {
    selfEdit.current = next
    if (draft === undefined) setInternal(next)
    onDraftChange?.(next)
  }

  const ref = React.useRef<HTMLTextAreaElement>(null)
  const composing = React.useRef(false)

  // Drop target: the whole composer, not the "+" button.
  //
  // A 28px circle was the only drop target, which asked the user to hit it
  // exactly. Files are dragged onto the writing area by habit, so the target
  // is the composer surface and the ring reports the state.
  //
  // `dragenter`/`dragleave` are counted rather than toggled: dragging over a
  // child fires `dragleave` on the parent, so a boolean flickers off mid-drag
  // on every child boundary. A depth counter returns to zero only when the
  // pointer really leaves.
  const [dropping, setDropping] = React.useState(false)
  const dragDepth = React.useRef(0)

  const hasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes("Files")

  function resetDrag() {
    dragDepth.current = 0
    setDropping(false)
  }

  // Autosize. Reset to `auto` first, or the box can only ever grow.
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, MAX_COMPOSER_HEIGHT_PX)}px`
  }, [value])

  // A SEEDED draft (revert / edit-queued / restored text from outside) lands
  // the caret at the end, ready to continue typing. It must NOT fire for
  // text the person is typing: `draft` is the controlled value here, so it
  // changes on every keystroke, and moving the caret to the end each time
  // sent the cursor to the last line the moment you deleted a character in
  // the middle of a longer message.
  //
  // A typed edit always arrives through `setValue` → `onDraftChange`, so the
  // value just emitted is recorded in `selfEdit`; an external seed is not.
  React.useEffect(() => {
    if (!draft) return
    if (selfEdit.current === draft) {
      selfEdit.current = null
      return
    }
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [draft])

  function submit() {
    const text = value.trim()
    if (!text || disabled) return
    // Mid-stream the send becomes a queue: the reply in flight is not
    // interrupted, and the sentence is not lost. Without a queue handler the
    // composer keeps its old behaviour and refuses.
    if (streaming) {
      if (!onQueue) return
      onQueue(text)
      setValue("")
      return
    }
    onSend(text)
    setValue("")
  }

  // Enter still submits while streaming when there is somewhere to put it.
  const canSend = value.trim().length > 0 && !disabled && (!streaming || Boolean(onQueue))

  return (
    <div
      // The bottom inset is the home indicator on a notched phone: with
      // `viewportFit: 'cover'` (app/layout.tsx) the page paints under it, so
      // a flat 16px would put the send button on top of the gesture bar.
      //
      // The horizontal padding matches `MessageScrollerContent`'s `px-5`, so
      // the field's left edge sits on the same line as the first character of
      // every answer above it. They were 12px and 16px apart from each other,
      // which is visible the moment a reply starts on a left edge.
      className={cn(
        "relative w-full px-5 pb-[max(1rem,env(safe-area-inset-bottom))]",
        className,
      )}
      onDragEnter={(e) => {
        if (!onAttach || disabled || streaming || !hasFiles(e)) return
        e.preventDefault()
        dragDepth.current += 1
        setDropping(true)
      }}
      onDragOver={(e) => {
        if (!onAttach || disabled || streaming || !hasFiles(e)) return
        // Without this the browser navigates to the file on drop.
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDropping(false)
      }}
      onDrop={(e) => {
        resetDrag()
        if (!onAttach || disabled || streaming) return
        e.preventDefault()
        const files = Array.from(e.dataTransfer.files)
        if (files.length > 0) onAttach(files)
      }}
    >
      <form
        className="mx-auto w-full max-w-3xl"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <InputGroup
          className={cn(
            // A soft, tall surface: this is a writing area, not a form field.
            // The radius tracks the one on the drop overlay below — two
            // different values is a visible seam the moment a drag starts.
            "rounded-[28px] border-border/70 bg-background/70 shadow-sm backdrop-blur",
            "transition-[border-color,box-shadow] duration-200",
            // FOCUS IS A BORDER SHIFT, NOT A RING.
            //
            // The shared InputGroup adds `ring-[3px]` plus `border-ring` on
            // focus-within. A 3px translucent ring sitting OUTSIDE a 1px
            // border renders as two concentric outlines — the "doubled
            // border" that made this composer look broken the moment the
            // caret landed in it. Neutralising both here (cn's tailwind-merge
            // lets a later class win) leaves one crisp edge plus a soft glow.
            "focus-within:border-foreground/25 focus-within:ring-0",
            // A drop shadow only — no 1px halo. A halo IS a second outline,
            // so keeping it would reintroduce the exact artefact this fixes.
            "focus-within:shadow-[0_10px_30px_-14px_rgb(0_0_0/0.40)]",
            // The drop state is an inset ring on the field itself, so the
            // target is visibly the whole writing area rather than its corner.
            dropping && "border-foreground/40 ring-2 ring-foreground/15",
          )}
        >
          {/* Overlay, not a sibling row: InputGroup is `flex-col`, so an
              absolutely positioned child still needs its inset anchored by a
              `relative` ancestor and `inset-0` to mean the field. Without
              `absolute` it took a row of its own and pushed the footer down. */}
          {dropping ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[28px] border border-dashed border-foreground/25 bg-background/85"
            >
              <span className="text-sm font-medium text-foreground">{t("chat.ai.dropToAttach")}</span>
            </div>
          ) : null}
          <InputGroupTextarea
            ref={ref}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData?.files ?? [])
              if (files.length === 0 || !onAttach || disabled) return
              // Only swallow the paste when there are real files; a text
              // paste must reach the textarea untouched.
              e.preventDefault()
              onAttach(files)
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return
              if (e.shiftKey) return
              if (e.nativeEvent.isComposing || composing.current) return
              e.preventDefault()
              submit()
            }}
            onCompositionStart={() => (composing.current = true)}
            onCompositionEnd={() => (composing.current = false)}
            rows={1}
            placeholder={placeholder ?? t("chat.ai.placeholderDefault")}
            aria-label={t("chat.ai.messageAria")}
            className={cn(
              // 16px on touch, 15.5px on a pointer device with roomier
              // padding. Safari zooms the page when a focused field is under
              // 16px, and never zooms back — the page stays magnified for the
              // whole conversation. The `max-h` comes from
              // MAX_COMPOSER_HEIGHT_PX below, the same ceiling the autosize
              // effect uses; one number, two readers.
              "min-h-[64px] px-5 pt-4 pb-2.5 text-base leading-relaxed sm:px-6 sm:text-[15.5px]",
              "placeholder:text-muted-foreground/70",
            )}
            style={{ maxHeight: MAX_COMPOSER_HEIGHT_PX }}
          />

          {attachments}

          {/*
            THE FOOTER: tools left, submit right, one row, items centred.
            `items-center` (not `items-end`) keeps every control on one
            optical line whether or not the textarea has grown.
          */}
          <div className="flex items-center gap-2.5 px-3 pb-3">
            {/*
              WRAPS ON A PHONE, scrolls on a desk. A single non-wrapping row
              at 360px ran the model picker past the edge, and a horizontal
              scroller with hidden bars gives no sign that anything is out
              there — the picker was simply cut mid-word. Wrapping costs one
              extra toolbar line on a narrow screen and nothing on a wide one.
            */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:flex-nowrap sm:overflow-x-auto sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden">
              {attach}
              {tools}
            </div>

            {busy ? (
              <span
                className="shrink-0 text-[11px] text-muted-foreground/70 tabular-nums"
                role="status"
              >
                {t("chat.ai.uploading")}
              </span>
            ) : null}

            {dictate}

            {streaming ? (
              <>
                {/* Mid-stream there are two things the user can want, so both
                    are offered — but only Stop keeps the filled slot. The
                    queue-send is outlined: it acts later, and a second filled
                    circle beside Stop would make the one control that
                    interrupts an answer ambiguous. Rendered only when there
                    is something to hold. */}
                {canSend ? (
                  <Button
                    type="submit"
                    size="icon"
                    variant="outline"
                    aria-label={t("chat.ai.sendAfter")}
                    title={t("chat.ai.sendAfter")}
                    className="size-9 shrink-0 rounded-full"
                  >
                    <ArrowUp className="size-4.5" strokeWidth={2.5} />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="icon"
                  onClick={onStop}
                  aria-label={t("chat.ai.stopGenerating")}
                  className="size-9 shrink-0 rounded-full"
                >
                  <Square className="size-3.5 fill-current" />
                </Button>
              </>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={!canSend}
                aria-label={t("chat.ai.sendMessage")}
                // Empty field: the control recedes to a hint rather than
                // sitting there as a dead filled circle.
                className="size-9 shrink-0 rounded-full disabled:bg-muted disabled:text-muted-foreground/50"
              >
                <ArrowUp className="size-4.5" strokeWidth={2.5} />
              </Button>
            )}
          </div>
        </InputGroup>
      </form>
    </div>
  )
}

/**
 * AttachControl — the "+" affordance.
 *
 * A ghost button, not a filled circle: the only filled control in the
 * composer is Send. Drag-and-drop and paste both route through `onAdd`, so
 * all three intake paths share one validator.
 */
export function AttachControl({
  onAdd,
  disabled,
  count = 0,
  max = MAX_ATTACHMENTS,
}: {
  onAdd: (files: File[]) => void
  disabled?: boolean
  count?: number
  max?: number
}) {
  const t = useT()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = React.useState(false)
  const remaining = max - count

  function pick(files: FileList | null) {
    if (!files || files.length === 0) return
    onAdd(Array.from(files).slice(0, Math.max(remaining, 0)))
  }

  return (
    <div
      className={cn(
        "relative flex items-center rounded-full",
        dragging && "ring-2 ring-ring/50",
      )}
      onDragOver={(e) => {
        if (disabled) return
        if (!Array.from(e.dataTransfer.types).includes("Files")) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (disabled) return
        e.preventDefault()
        setDragging(false)
        pick(e.dataTransfer.files)
      }}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        onChange={(e) => {
          pick(e.target.files)
          // Reset so picking the same file twice still fires a change.
          e.target.value = ""
        }}
        aria-label={t("chat.ai.attachFiles")}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled || remaining <= 0}
        onClick={() => inputRef.current?.click()}
        title={
          remaining <= 0
            ? t("chat.ai.upToFiles", { max: String(max) })
            : t("chat.ai.attachFiles")
        }
        aria-label={t("chat.ai.attachFiles")}
        // 36px, not the primitive's 28px: the "+" is the smallest target in
        // the composer and sat below the 44px touch minimum on every phone.
        className="size-9 rounded-full text-muted-foreground"
      >
        <Plus className="size-4.5" />
      </Button>
    </div>
  )
}
