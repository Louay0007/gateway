import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasLiveSession } from "@/lib/auth/authorize";
import { AuthShell } from "@/components/auth/auth-shell";
import { getT } from "@/lib/i18n/server";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { SocialBlock, SocialNotice } from "@/components/auth/social-buttons";
import { offeredProviders } from "@/lib/auth/oauth";

export const metadata: Metadata = {
  title: "Create Your Zaino AI Account",
  description:
    "Sign up for Zaino AI — get instant API keys, usage-based billing, and paid plans arranged over WhatsApp.",
};

/**
 * /sign-up — same social row as /sign-in (plan §7 lists both).
 *
 * The buttons start the SAME flow: an unknown email at the provider creates
 * an identity here, a known one signs in. There is no separate "register"
 * path at a provider, so one set of buttons serves both pages and there is
 * only one flow to get wrong.
 */
export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ social?: string }>;
}) {
  const { t } = await getT();
  // Same gate as /sign-in: a parseable-but-stale token must reach a form
  // that replaces it, not a redirect pair it can never satisfy. Same
  // destination too — /chat, so signup, sign-in and the landing page all
  // agree on where a session begins.
  if (await hasLiveSession()) redirect("/chat");

  const params = await searchParams;
  const providers = offeredProviders();

  return (
    <AuthShell
      title={t("auth.signUp.title")}
      subtitle={t("auth.signUp.subtitle")}
      footer={
        <>
          {t("auth.signUp.haveAccount")}{" "}
          <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
            {t("auth.signUp.signInLink")}
          </Link>
        </>
      }
    >
      <SocialNotice reason={params.social} t={t} />
      <SocialBlock providers={providers} returnTo="/chat" t={t} />
      <SignUpForm />
    </AuthShell>
  );
}
