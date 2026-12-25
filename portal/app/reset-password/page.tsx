import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RequestResetForm } from "@/components/auth/reset-forms";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.reset.title") };
}

export default async function ResetPasswordPage() {
  const { t } = await getT();
  return (
    <AuthShell
      title={t("auth.reset.title")}
      subtitle={t("auth.reset.subtitle")}
      footer={
        <>
          {t("auth.reset.remembered")}{" "}
          <Link href="/sign-in" className="text-black underline-offset-4 hover:underline">
            {t("auth.reset.back")}
          </Link>
        </>
      }
    >
      <RequestResetForm />
    </AuthShell>
  );
}
