"use client";

import { localize } from "@/lib/i18n/messages";
import { useActionState } from "react";
import { useT } from "@/lib/i18n/client";
import { AuthSubmitButton } from "@/components/auth/submit-button";
import {
  confirmEmailAction,
  resendVerificationAction,
  type ConfirmEmailState,
  type ResendState,
} from "@/lib/auth/verify-actions";

/**
 * ConfirmEmailForm — the "Confirm your email" button.
 *
 * A button, not an auto-submitting page: scanners fetch links before a
 * human does, and a link that consumes on GET would verify an address
 * nobody confirmed and burn the token before the customer clicks it.
 */
export function ConfirmEmailForm({ token }: { token: string }) {
  const t = useT();
  const [state, action] = useActionState(confirmEmailAction, {} as ConfirmEmailState);

  if (state.done) {
    return (
      <div
        role="status"
        className="rounded-lg border border-border bg-muted px-4 py-5 text-center"
      >
        <p className="text-sm font-medium text-foreground">{t("auth.verify.confirmed")}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {state.email ? `${state.email} — ` : ""}{t("auth.verify.canStart")}
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      {state.error ? (
        <p role="alert" aria-live="assertive" className="text-sm text-destructive">
          {localize(state.error)}
        </p>
      ) : null}
      <AuthSubmitButton label={t("auth.verify.confirm")} pendingLabel={t("auth.verify.confirming")} />
    </form>
  );
}

/**
 * ResendVerification — the dashboard's recovery path when the first mail
 * was lost. Sends only to the signed-in identity.
 */
export function ResendVerification() {
  const t = useT();
  const [state, action] = useActionState(resendVerificationAction, {} as ResendState);

  if (state.done) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t("auth.verify.resentDetail")}
      </p>
    );
  }

  return (
    <form action={action} className="space-y-3">
      {state.error ? (
        <p role="alert" aria-live="assertive" className="text-sm text-destructive">
          {localize(state.error)}
        </p>
      ) : null}
      <AuthSubmitButton label={t("auth.verify.resendButton")} pendingLabel={t("auth.verify.sending")} />
    </form>
  );
}
