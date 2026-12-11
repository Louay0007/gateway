/**
 * The plan wall, in one place.
 *
 * `/api/chat` cuts every spending surface the same way, and since 0066 there
 * are THREE distinct refusals that used to wear one status:
 *
 *   cut      no access — a paused subscription or a suspended org (402).
 *   free     the daily message cap is spent — retryable, resets at midnight
 *            Tunis (429). The account is valid; it is a pace limit.
 *   exhausted  a paid account has spent its API prompts — but CHAT IS STILL
 *            UNLIMITED, so this is not a chat refusal at all. The API wall
 *            (`apiWallReason`) owns that copy; chat must never see it.
 *
 * Scheduled prompts are automatic turns, so they hit the identical wall —
 * spelled once here so the routes and the job cannot drift into disagreeing
 * about what a customer may spend.
 */
import { jsonError } from '@/lib/api/errors';
import type { ApiErrorCode } from '@/lib/api/errors';
import type { AllowedModelsResult } from '@/lib/entitlements/allowed-models';

export interface WallReason {
  code: ApiErrorCode;
  message: string;
}

/** Why a CHAT turn is refused, or null when it may proceed. */
export function wallReason(
  wall: AllowedModelsResult,
  alias?: string,
): WallReason | null {
  // Cut: no access of any kind. This is the only "choose a plan" left —
  // and it is about a suspended/paused account, not a missing one: a
  // missing subscription is the free tier now, and it can chat.
  if (wall.kind === 'cut') {
    return {
      code: 'payment_required',
      message:
        'Chat is paused on this account. Resume your plan from the dashboard to continue.',
    };
  }

  // Free: chat is allowed until the DAILY counter says otherwise. This
  // function cannot know the count (the route reserves atomically and
  // catches the refusal there), so it never refuses a free turn here —
  // `chatModels` is non-empty for free by construction.
  // Paid: chat is unlimited. Trial: `chatModels` empties once its 50
  // prompts are spent, and that is the one non-cut emptiness left.

  if (wall.chatModels.length === 0) {
    // Only a spent TRIAL reaches here (paid chatModels is never emptied;
    // free's is never emptied). Its copy is about the 50-prompt meter.
    return {
      code: 'forbidden',
      message:
        'Your trial has used its 50 prompts. Choose a plan to keep chatting — the free tier also gives you 30 messages a day.',
    };
  }

  if (alias && !wall.chatModels.includes(alias)) {
    return {
      code: 'forbidden',
      message: 'That model is not available on your plan. Pick another from the list.',
    };
  }
  return null;
}

/** A chat refusal Response, or null when the caller may proceed. */
export function wallRefusal(
  wall: AllowedModelsResult,
  alias?: string,
): Response | null {
  const reason = wallReason(wall, alias);
  return reason ? jsonError(reason.code, reason.message) : null;
}

/**
 * Why an API call is refused, or null when it may proceed.
 *
 * Separate from `wallReason` because the API wall and the chat wall are now
 * different questions. A paid account out of prompts has an empty
 * `apiModels` and a full `chatModels` — chat proceeds, the API does not, and
 * the copy says so. The playground and any in-process spend path use this.
 */
export function apiWallReason(
  wall: AllowedModelsResult,
  alias?: string,
): WallReason | null {
  if (wall.kind === 'cut') {
    return {
      code: 'payment_required',
      message: 'API access is paused on this account. Resume your plan to continue.',
    };
  }
  if (wall.kind === 'free') {
    return {
      code: 'payment_required',
      message:
        'API keys are a paid feature. The free tier is chat only — upgrade to issue a key.',
    };
  }
  if (wall.apiModels.length === 0) {
    // Paid or trial, prompts spent. Name the reset if we know it.
    const reset = wall.period?.end
      ? new Date(wall.period.end).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          timeZone: 'UTC',
        })
      : null;
    return {
      code: 'forbidden',
      message: reset
        ? `You've used this period's API prompts. Chat is still unlimited — your prompts reset ${reset}.`
        : "You've used this period's API prompts. Chat is still unlimited — your prompts reset at renewal.",
    };
  }
  if (alias && !wall.apiModels.includes(alias)) {
    return {
      code: 'forbidden',
      message: 'That model is not available on your plan. Pick another from the list.',
    };
  }
  return null;
}

/** An API refusal Response, or null when the caller may proceed. */
export function apiWallRefusal(
  wall: AllowedModelsResult,
  alias?: string,
): Response | null {
  const reason = apiWallReason(wall, alias);
  return reason ? jsonError(reason.code, reason.message) : null;
}
