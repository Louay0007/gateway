import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ConfirmEmailForm } from "@/components/auth/verify-email-forms";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("auth.verify.metaTitle") };
}

/**
 * /verify-email/[token] — the page the confirmation mail links to.
 *
 * The token is the PATH SEGMENT, matching `verifyLink()` in
 * lib/auth/verify-tokens.ts. The page renders a form; only submitting it
 * consumes the token, so a mail scanner fetching the URL cannot verify the
 * address or burn the link.
 */
export default async function VerifyEmailPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { t } = await getT();

  return (
    <AuthShell
      title={t("auth.verify.title")}
      subtitle={t("auth.verify.tokenSubtitle")}
      footer={
        <>
          {t("auth.verify.backTo")}{" "}
          <Link href="/dashboard" className="text-foreground underline-offset-4 hover:underline">
            {t("auth.verify.yourDashboard")}
          </Link>
        </>
      }
    >
      <ConfirmEmailForm token={token} />
    </AuthShell>
  );
}
