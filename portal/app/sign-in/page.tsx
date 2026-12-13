import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasLiveSession } from "@/lib/auth/authorize";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { SocialBlock, SocialNotice } from "@/components/auth/social-buttons";
import { offeredProviders } from "@/lib/auth/oauth";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Sign In to Zaino AI",
  description:
    "Sign in to Zaino AI — manage API keys, view usage, and handle billing for your organisation.",
};

/**
 * /sign-in — signed-in visitors bounce to /chat (an authed user has no
 * business on the sign-in form). callbackUrl passes through only when it is
 * a same-site relative path; the server action re-validates.
 *
 * WHY /chat AND NOT /dashboard. The landing page sends a signed-in visitor
 * to /chat (app/(marketing)/page.tsx), so defaulting the form to /dashboard
 * meant two different answers to "where do I land when I sign in": bounce
 * off `/` and you get chat, sign out and back in and you get the console.
 * Chat is the product; the console is one click away in its sidebar.
 *
 * The redirect is gated on hasLiveSession(), NOT on auth(): a JWT that
 * parses but no longer resolves to a live user (stale password stamp, or a
 * deleted domain row) must land here on the form, because the shell gate
 * rejects the same token and would otherwise bounce back forever. See
 * hasLiveSession.
 *
 * SOCIAL PROVIDERS ARE RESOLVED ON THE SERVER each render, so a provider
 * whose env vars are missing has no button (components/auth/social-buttons).
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{
    callbackUrl?: string;
    passwordChanged?: string;
    /** Set by the OAuth callback on a failure, or 'cancelled'. */
    social?: string;
    /** Set when a social signup landed with an unverified address. */
    verify?: string;
  }>;
}) {
  if (await hasLiveSession()) redirect("/chat");

  const params = await searchParams;
  const raw = params.callbackUrl ?? "/chat";
  const callbackUrl = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/chat";

  // The password form signs you out of everything, including the tab you
  // changed it in, and lands here. Without this the redirect was
  // unexplained: you were told "sign in again" by a toast you had 0.2s to
  // read, then dropped on a bare form with no memory of why.
  const changed = params.passwordChanged === "1";

  const providers = offeredProviders();
  const { t } = await getT();

  return (
    <AuthShell
      title={t("auth.signIn.title")}
      subtitle={
        changed ? t("auth.signIn.passwordChanged") : t("auth.signIn.subtitle")
      }
      footer={
        <>
          {t("auth.signIn.noAccount")}{" "}
          <Link href="/sign-up" className="text-foreground underline underline-offset-4 hover:text-foreground/80">
            {t("auth.signIn.createAccount")}
          </Link>
        </>
      }
    >
      <SocialNotice reason={params.social} t={t} />

      <SocialBlock providers={providers} returnTo={callbackUrl} t={t} />

      <SignInForm callbackUrl={callbackUrl} />
    </AuthShell>
  );
}
