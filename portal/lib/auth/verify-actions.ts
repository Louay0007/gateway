'use server';

/**
 * Email-verification server actions.
 *
 * Same shape as the reset actions: the form decides nothing, the action
 * validates and answers a small state object.
 *
 * The confirmation is a POST, not a GET, on purpose. Mail clients and
 * corporate scanners fetch links before the human sees them; a GET that
 * consumes the token would let a robot verify the address and, worse, burn
 * the link before the customer clicks it. The page renders a button; only
 * the button's submit consumes.
 */

import { consumeVerificationToken, sendVerificationEmail } from '@/lib/auth/verify-email';
import { currentUser } from '@/lib/auth/authorize';
import { getT } from '@/lib/i18n/server';

export interface ConfirmEmailState {
  done?: boolean;
  error?: string;
  /** The address that was confirmed, for the success copy. */
  email?: string;
}

export interface ResendState {
  done?: boolean;
  error?: string;
}

export async function confirmEmailAction(
  _prev: ConfirmEmailState,
  formData: FormData,
): Promise<ConfirmEmailState> {
  const { t } = await getT();
  const token = String(formData.get('token') ?? '').trim();
  if (!token) {
    return { error: t('auth.verify.errorIncomplete') };
  }

  const result = await consumeVerificationToken(token);
  if (!result.ok) {
    return { error: t('auth.verify.errorInvalid') };
  }
  return { done: true, email: result.email };
}

/**
 * Resend from the dashboard. Requires a session; sends to the signed-in
 * identity only, so it cannot be used to spray arbitrary addresses.
 */
export async function resendVerificationAction(
  _prev: ResendState,
): Promise<ResendState> {
  const { t } = await getT();
  const user = await currentUser();
  if (!user) return { error: t('auth.verify.errorSignInFirst') };

  const result = await sendVerificationEmail(user.authId);
  if (result.sent) return { done: true };
  if (result.reason === 'already_verified') {
    return { done: true };
  }
  return { error: t('auth.verify.errorSendFailed') };
}
