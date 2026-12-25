"use client"

import { localize } from "@/lib/i18n/messages";
import * as React from "react"
import { cn } from "cn"
import { FileText, Image as ImageIcon, Loader2, Table2, X } from "lucide-react"
import { MAX_ATTACHMENTS } from "@/lib/chat/attachments"
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Attachment — the chip row and the attach control.
 *
 * THREE STATES, EACH VISIBLE rather than implied:
 *
 *   UPLOADING  the chip appears immediately with a spinner. The file is
 *              parsed server-side, and a control that does nothing for two
 *              seconds gets double-clicked.
 *   READY      name, kind icon, extracted size — so the user can see the
 *              document was READ, not merely attached.
 *   FAILED     the reason, on the chip, with a dismiss. A failure that only
 *              reaches the console is a file that silently does not exist.
 *
 * PASTE, DROP AND PICK ARE ONE PATH. All three funnel through `onAdd`, so
 * the "what is a valid file" check lives in exactly one place. Splitting it
 * is how a paste ends up bypassing the size limit.
 *
 * FILES ARE NOT SENT FROM HERE. They go to POST /api/attachments, which
 * parses once and stores the text; the turn then carries only ids.
 */

export interface AttachmentChip {
  localId: string
  status: "uploading" | "ready" | "error"
  filename: string
  id?: string
  kind?: string
  chars?: number
  truncated?: boolean
  error?: string
  /**
   * Local object URL for the picked file's bytes, for click-to-preview.
   * Never leaves the browser — the server stores its own copy under `id`.
   * The owner (ChatView) revokes it when the chip is removed or sent.
   */
  previewUrl?: string
}

/**
 * Re-exported from the policy module rather than restated: a second copy is
 * how the picker came to offer formats the route refused. The server is
 * still the only check — `accept` is a filter a user can switch off.
 */
export { ACCEPT_ATTRIBUTE as ACCEPT_EXTENSIONS, MAX_ATTACHMENTS as MAX_FILES } from "@/lib/chat/attachments"

export function AttachmentRow({
  chips,
  onRemove,
  className,
  ...props
}: React.ComponentProps<"ul"> & {
  chips: AttachmentChip[]
  onRemove: (localId: string) => void
}) {
  const t = useT()
  const [preview, setPreview] = React.useState<AttachmentChip | null>(null)

  if (chips.length === 0) return null
  return (
    <>
      <ul
        data-slot="attachment-row"
        aria-label={t("chat.ai.attachedFiles")}
        // `px-5` matches the textarea's own horizontal padding, so a chip's
        // icon sits on the same optical line as the first character of the
        // message it belongs to. `px-4` left it 4px short of that line.
        className={cn("flex flex-wrap gap-2 px-5 pt-1 pb-2.5", className)}
        {...props}
      >
        {chips.map((chip) => {
          const previewable =
            Boolean(chip.previewUrl) &&
            (chip.kind === "image" || guessKind(chip.filename) === "image")
          return (
            <li key={chip.localId}>
              <div
                className={cn(
                  // 13px, `px-2.5 py-1.5`: the chip is a removable object, so it
                  // needs to be big enough to aim at, and the old 12px on
                  // `py-1` put the dismiss target at 18px tall.
                  "group flex max-w-[280px] flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-[13px]",
                  chip.status === "error"
                    ? "border-destructive/40 bg-destructive/5 text-destructive"
                    : "border-border bg-muted/50",
                )}
                title={chip.error ?? chip.filename}
              >
                <div className="flex items-center gap-2">
                  <KindIcon kind={chip.kind} filename={chip.filename} />
                  {previewable ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setPreview(chip)}
                      aria-label={t("chat.ai.previewFile", { name: chip.filename })}
                      title={t("chat.ai.previewFile", { name: chip.filename })}
                      className="h-auto min-w-0 cursor-zoom-in justify-start rounded px-0 py-0 text-[13px] font-medium hover:bg-transparent hover:underline hover:underline-offset-2"
                    >
                      <span className="truncate">{chip.filename}</span>
                    </Button>
                  ) : (
                    <span className="truncate font-medium">{chip.filename}</span>
                  )}
                  {chip.status === "uploading" && (
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label={t("chat.ai.uploadingAria")} />
                  )}
                  {chip.status === "ready" && chip.chars !== undefined && (
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatChars(chip.chars)}
                      {chip.truncated ? t("chat.ai.cut") : ""}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onRemove(chip.localId)}
                    aria-label={t("chat.ai.removeFile", { name: chip.filename })}
                    className="shrink-0 text-muted-foreground"
                  >
                    <X />
                  </Button>
                </div>
                {/* The reason ON the chip, not only in its title tooltip:
                    a red filename with no visible cause read as decoration,
                    and the prompt then went out without the file while its
                    owner believed it attached. Two lines, then the title
                    carries the rest on hover. */}
                {chip.status === "error" && chip.error ? (
                  <p className="line-clamp-2 pl-6 text-[11px] leading-snug break-words">
                    {localize(chip.error)}
                  </p>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>

      <Dialog
        open={preview !== null}
        onOpenChange={(next) => {
          if (!next) setPreview(null)
        }}
      >
        <DialogContent className="max-w-3xl p-2 sm:p-2.5">
          <DialogTitle className="sr-only">
            {preview
              ? t("chat.ai.previewFile", { name: preview.filename })
              : t("chat.ai.imagePreview")}
          </DialogTitle>
          {preview?.previewUrl ? (
            <img
              src={preview.previewUrl}
              alt={preview.filename}
              className="max-h-[78vh] w-full rounded-md object-contain"
            />
          ) : null}
          <p className="truncate px-1 pb-1 text-xs text-muted-foreground">
            {preview?.filename}
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}

function KindIcon({ kind, filename }: { kind?: string; filename: string }) {
  const resolved = kind ?? guessKind(filename)
  const cls = "size-4 shrink-0 text-muted-foreground"
  if (resolved === "image") return <ImageIcon className={cls} aria-hidden />
  if (resolved === "sheet") return <Table2 className={cls} aria-hidden />
  return <FileText className={cls} aria-hidden />
}

export function guessKind(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? ""
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image"
  if (["xlsx", "xls", "csv", "tsv"].includes(ext)) return "sheet"
  return "text"
}

/** Same units as the server's prompt notice, so the two never disagree. */
export function formatChars(chars: number): string {
  if (chars < 1000) return `${chars}`
  if (chars < 1_000_000) return `${(chars / 1000).toFixed(0)}k`
  return `${(chars / 1_000_000).toFixed(1)}M`
}
