import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { CompleteResetForm } from "@/components/auth/reset-forms";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("auth.reset.metaChooseTitle") };
}

export default async function ResetTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { token: pathToken } = await params;
  const { token: queryToken } = await searchParams;
  const { t } = await getT();

  /**
   * The token is the PATH SEGMENT — that is what `resetLink()` builds, and
   * what the hidden field below carries.
   *
   * `?token=` is accepted as a FALLBACK because links were already sent in
   * the old `/reset-password/confirm?token=…` shape. Those URLs resolve
   * against this same route with `params.token === "confirm"`, so without
   * the fallback every outstanding reset link would keep failing exactly
   * as it did before the fix.
   *
   * The query wins when present, because that is the one shape where the
   * path segment is not the token.
   */
  const token = queryToken ?? pathToken;

  return (
    <AuthShell
      title={t("auth.reset.chooseTitle")}
      subtitle={t("auth.reset.tokenSubtitle")}
      footer={
        <>
          {t("auth.reset.expiredPrompt")}{" "}
          <Link href="/reset-password" className="text-black underline-offset-4 hover:underline">
            {t("auth.reset.requestNew")}
          </Link>
        </>
      }
    >
      <CompleteResetForm token={token} />
    </AuthShell>
  );
}
