"use client";

import * as React from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import {
  nextRating,
  normalizeComment,
  MAX_FEEDBACK_COMMENT,
  type Rating,
} from "@/lib/chat/feedback";

/**
 * FeedbackBar — thumbs up/down on one answer (0064).
 *
 * IT SITS IN THE TURN'S ACTION ROW, not on its own line. The reply's
 * toolbar already holds Copy, the token counts and Regenerate; a rating is
 * the same kind of per-turn action and belongs beside them, not as a second
 * bar that pushes the next turn down.
 *
 * OPTIMISTIC, THEN HONEST. The pressed state flips immediately — a thumb
 * that waits 300ms for a round trip reads as broken — and reverts with a
 * toast if the write fails. That is the only way a one-click control stays
 * one click.
 *
 * THE "WHY" IS OFFERED ONLY ON A DOWN, and only for a moment. Asking for a
 * reason on a THUMBS-UP is friction for no signal; asking on a thumbs-down
 * is where a one-line note ("wrong file", "hallucinated an API") is worth
 * more than the rating itself. It stays optional: a person can rate and
 * walk away.
 *
 * THE RATING IS RE-RATEABLE. Pressing the thumb you already pressed clears
 * it (`nextRating`), so a misclick is undone by the same gesture; pressing
 * the other switches. The buttons report this with `aria-pressed`, which is
 * also what a screen reader announces.
 */
export function FeedbackBar({
  messageId,
  initial = null,
  disabled = false,
  className,
}: {
  messageId: string;
  /** The rating this user already gave, seeded by the page on reopen. */
  initial?: Rating;
  /** While the turn is still streaming there is nothing final to rate. */
  disabled?: boolean;
  className?: string;
}) {
  const t = useT();
  const [rating, setRating] = React.useState<Rating>(initial);
  const [busy, setBusy] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [comment, setComment] = React.useState("");
  // The last rating the SERVER accepted. On failure we fall back to this,
  // not to `initial`, so a first failed click does not also lose a rating
  // set seconds earlier.
  const confirmed = React.useRef<Rating>(initial);
  // The reason already written, so the blur and the submit do not send the
  // same one-line note twice and toast twice.
  const savedReason = React.useRef<string | null>(null);

  /**
   * `quiet` suppresses the toast on the follow-up that only attaches a
   * reason: the rating itself already announced itself, and a second
   * "thanks" for typing a note is noise.
   */
  async function submit(next: Rating, why: string | null, quiet = false) {
    if (busy) return;
    const previous = confirmed.current;
    setRating(next);
    setBusy(true);

    try {
      const res = await fetch(`/api/chat/messages/${messageId}/feedback`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: next, comment: why }),
      });
      if (!res.ok) throw new Error("feedback failed");
      confirmed.current = next;
      if (next === "down") savedReason.current = why;
      if (!quiet) {
        toast.success(
          next === "up"
            ? t("chat.feedback.toastUp")
            : next === "down"
              ? t("chat.feedback.toastDown")
              : t("chat.feedback.toastRemoved"),
        );
      }
    } catch {
      setRating(previous);
      if (!quiet) toast.error(t("chat.feedback.toastError"));
    } finally {
      setBusy(false);
    }
  }

  function press(pressed: "up" | "down") {
    if (disabled || busy) return;
    const next = nextRating(rating, pressed);
    setRating(next);

    if (next === "down") {
      // Save the rating immediately so a person who never types a reason
      // still rated it. The optional "why" becomes a quiet follow-up.
      savedReason.current = null;
      setAsking(true);
      void submit("down", null);
      return;
    }

    // Switch to up, or clear: one write, one toast.
    setAsking(false);
    setComment("");
    savedReason.current = null;
    void submit(next, null);
  }

  /** Send the reason at most once; blur and submit both call this. */
  function flushReason() {
    if (rating !== "down") return;
    const why = normalizeComment(comment);
    if (!why || why === savedReason.current) return;
    savedReason.current = why;
    void submit("down", why, true);
  }

  return (
    <div
      data-slot="feedback-bar"
      // A ROW, not a column: this lives inside the turn's action row, so
      // when the optional "why" opens the input sits beside the thumbs and
      // wraps onto the next line on a narrow screen instead of forcing the
      // whole toolbar to grow first.
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <div
        role="group"
        aria-label={t("chat.feedback.rateAria")}
        className="flex items-center gap-0.5"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled || busy}
          aria-pressed={rating === "up"}
          aria-label={t("chat.feedback.good")}
          title={t("chat.feedback.good")}
          onClick={() => press("up")}
          className={cn(
            "rounded-full text-muted-foreground",
            // The pressed thumb takes ink AND a tone step, so the state is
            // readable at a glance without a loud filled block: the icon
            // darkening is the primary cue, the subtle surface is the
            // secondary one (same calm-active rule as the sidebar rows).
            rating === "up" && "bg-accent text-foreground",
          )}
        >
          <ThumbsUp className="size-3.5" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled || busy}
          aria-pressed={rating === "down"}
          aria-label={t("chat.feedback.bad")}
          title={t("chat.feedback.bad")}
          onClick={() => press("down")}
          className={cn(
            "rounded-full text-muted-foreground",
            rating === "down" && "bg-accent text-foreground",
          )}
        >
          <ThumbsDown className="size-3.5" aria-hidden />
        </Button>
      </div>

      {asking && rating === "down" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            flushReason();
            setAsking(false);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor={`why-${messageId}`} className="sr-only">
            {t("chat.feedback.whyLabel")}
          </label>
          <input
            id={`why-${messageId}`}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onBlur={flushReason}
            maxLength={MAX_FEEDBACK_COMMENT}
            placeholder={t("chat.feedback.whyPlaceholder")}
            // 16px on touch so Safari does not zoom the page, 13px on a
            // pointer; the same rule the composer follows.
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-base outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-[13px]"
          />
          <Button type="submit" variant="outline" size="sm" disabled={busy}>
            {t("chat.feedback.send")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
