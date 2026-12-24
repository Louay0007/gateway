'use server';

/**
 * Password-reset server actions.
 *
 * Both follow the sign-up/sign-in shape (useActionState + field errors)
 * so the forms stay client components that decide nothing.
 *
 * The request action answers `done` in EVERY case — unknown email,
 * throttled, or sent. The only distinction a caller can observe is time,
 * which is the price of not leaking which addresses have accounts.
 */

import { z } from 'zod';
import { completePasswordReset, requestPasswordReset } from '@/lib/auth/reset';
import { checkThrottle, recordFailure } from '@/lib/auth/throttle';
import { getT } from '@/lib/i18n/server';

export interface ResetRequestState {
  done?: boolean;
  error?: string;
  fieldErrors?: { email?: string };
}

export interface ResetConfirmState {
  done?: boolean;
  error?: string;
  fieldErrors?: { password?: string; confirmPassword?: string };
}

const emailSchema = z.string().email().max(320);
const passwordSchema = z.string().min(12).max(256);

/** Reset requests are throttled on the identity — spraying one inbox. */
function throttleId(email: string): string {
  return `reset:${email}`;
}

export async function requestResetAction(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const { t } = await getT();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();

  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) {
    return { fieldErrors: { email: t('auth.reset.errorEmailInvalid') } };
  }

  const state = await checkThrottle(throttleId(email), 'unknown');
  if (state.blocked) {
    // Same answer as success: a blocked caller learns nothing about the
    // account, and a real user is told to wait rather than "no user".
    return { done: true };
  }

  try {
    // requestPasswordReset reports a mail failure by RETURNING, not by
    // throwing — so discarding the result here would make a dead
    // transport look exactly like a delivered reset.
    const result = await requestPasswordReset(email);
    if (!result.sent && result.reason === 'send_failed') {
      await recordFailure(throttleId(email), 'unknown').catch(() => {});
    }
  } catch {
    // Never surface a mail failure as a difference in the response.
    await recordFailure(throttleId(email), 'unknown').catch(() => {});
  }

  return { done: true };
}

export async function completeResetAction(
  _prev: ResetConfirmState,
  formData: FormData,
): Promise<ResetConfirmState> {
  const { t } = await getT();
  const raw = {
    token: String(formData.get('token') ?? ''),
    password: String(formData.get('password') ?? ''),
    confirmPassword: String(formData.get('confirmPassword') ?? ''),
  };

  const fieldErrors: ResetConfirmState['fieldErrors'] = {};
  if (!raw.token) {
    return { error: t('auth.reset.errorIncomplete') };
  }
  const pw = passwordSchema.safeParse(raw.password);
  if (!pw.success) {
    fieldErrors.password =
      raw.password.length > 256
        ? t('auth.reset.errorPasswordLong')
        : t('auth.reset.errorPasswordShort');
  }
  if (raw.password !== raw.confirmPassword) {
    fieldErrors.confirmPassword = t('auth.reset.errorMismatch');
  }
  if (fieldErrors.password || fieldErrors.confirmPassword) {
    return { fieldErrors };
  }

  const result = await completePasswordReset(raw.token, raw.password);
  if (!result.ok) {
    // One message for expired, unknown, and already-used tokens.
    return { error: t('auth.reset.errorInvalid') };
  }

  return { done: true };
}
