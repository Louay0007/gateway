/**
 * Message feedback — the pure half, so the rules can be checked without a
 * browser or a database.
 *
 * WHY THIS EXISTS AT ALL. There was no in-product way to say an answer was
 * wrong — the only channel was a support email with no link back to the
 * turn, the model and the cost. A rating is the one signal that lets an
 * operator tell "answered badly" from "asked something hard".
 *
 * THE THREE STATES ARE THE DESIGN:
 *
 *   up    the answer was good.
 *   down  the answer was wrong (optionally with a one-line why).
 *   null  no rating / rating cleared.
 *
 * A rating is PER (message, user) and re-rateable: a second click on the
 * same thumb CLEARS it, and clicking the other thumb SWITCHES it. That is
 * why the API takes a nullable rating rather than two booleans — one value,
 * three outcomes, no way to be "up and down at once".
 */

/** What a person can say about one answer. `null` = no rating. */
export type Rating = 'up' | 'down' | null;

/** The stored row shape the panel reads back. */
export interface FeedbackRow {
  messageId: string;
  rating: Exclude<Rating, null>;
  comment: string | null;
  updatedAt: string;
}

/**
 * The next rating given the current one and the thumb pressed.
 *
 * PRESSING THE THUMB YOU ALREADY HAVE CLEARS IT (toggle), so a misclick is
 * undone by the same gesture that made it. Pressing the OTHER thumb
 * switches. This is the whole interaction; keeping it here means the button
 * component carries no branch and the rule has one testable home.
 */
export function nextRating(current: Rating, pressed: Exclude<Rating, null>): Rating {
  return current === pressed ? null : pressed;
}

/** Max length of the optional one-line reason, enforced on both ends. */
export const MAX_FEEDBACK_COMMENT = 280;

/**
 * Trim and clamp a comment, returning `null` for "nothing worth storing".
 *
 * A whitespace-only comment is absent, not an empty string — otherwise the
 * panel renders a quote block that is blank.
 */
export function normalizeComment(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_FEEDBACK_COMMENT);
}

/**
 * A rating is only meaningful on an assistant turn that actually streamed
 * an answer. Rating your own question, or an empty turn cut off before the
 * first token, would put a thumbs-down against nothing.
 */
export function canRate(input: {
  role: 'user' | 'assistant';
  content: string;
}): boolean {
  return input.role === 'assistant' && input.content.trim().length > 0;
}

/**
 * The customer-facing toast for a stored rating. Kept next to the rules so
 * the same sentence is not reworded at each call site.
 */
export function feedbackToast(rating: Rating): string {
  if (rating === 'up') return 'Thanks — marked as helpful.';
  if (rating === 'down') return 'Thanks — we will use this to improve.';
  return 'Rating removed.';
}
