"use client";

import { localize } from "@/lib/i18n/messages";
import { useActionState } from "react";
import Link from "next/link";
import { signInAction, type AuthFormState } from "@/lib/auth/actions";
import { AuthField } from "@/components/auth/auth-fields";
import { AuthSubmitButton } from "@/components/auth/submit-button";
import { useT } from "@/lib/i18n/client";

/**
 * SignInForm — email + password, nothing else.
 *
 * Data contract (matches signInAction in lib/auth/actions.ts):
 *   form fields: email, password, callbackUrl (hidden)
 *   returns: { fieldErrors?: { email?, password? }, error?: string }
 * The form decides nothing: it posts FormData, renders what comes back.
 * Generic failure copy is intentional — the backend never distinguishes
 * "no such account" from "wrong password" (enumeration defence).
 */
const INITIAL: AuthFormState = {};

export function SignInForm({ callbackUrl }: { callbackUrl: string }) {
  const t = useT();
  const [state, action] = useActionState(signInAction, INITIAL);
  return (
    <form action={action} className="space-y-5" noValidate={false}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <AuthField
        id="email"
        name="email"
        label={t("auth.signIn.email")}
        type="email"
        autoComplete="email"
        error={state.fieldErrors?.email}
      />
      <div>
        <AuthField
          id="password"
          name="password"
          label={t("auth.signIn.password")}
          type="password"
          autoComplete="current-password"
          error={state.fieldErrors?.password}
        />
        <div className="mt-2 min-h-11 text-right">
          <Link
            href="/reset-password"
            className="inline-flex min-h-11 items-center rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline dark:hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/40 dark:focus-visible:ring-border/40 focus-visible:outline-none"
          >
            {t("auth.signIn.forgot")}
          </Link>
        </div>
      </div>
      {state.error ? (
        <p role="alert" aria-live="assertive" className="text-sm text-destructive">
          {localize(state.error)}
        </p>
      ) : null}
      <AuthSubmitButton label={t("auth.signIn.submit")} pendingLabel={t("auth.signIn.submitting")} />
    </form>
  );
}
