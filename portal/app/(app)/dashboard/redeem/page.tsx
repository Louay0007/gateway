import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { auth } from "@/auth";
import { requireActiveOrg } from "@/lib/auth/authorize";
import { ActivationCodeForm } from "@/components/dashboard/activation-code-form";
import { livePaidMonthEnd } from "@/lib/activation-codes/service";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/dashboard/panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("dash.meta.redeem") };
}

/**
 * /dashboard/redeem — apply an activation code (0073): one paid month of Zaino
 * Pro or Max, bought over WhatsApp.
 *
 * The form is hidden while a paid month is still running: a code applied then
 * is refused (409) and kept for the next month.
 */
export default async function RedeemPage() {
  const session = await auth();
  if (!session?.user) redirect("/sign-in");

  let orgId: string;
  try {
    const { orgId: resolved } = await requireActiveOrg();
    orgId = resolved;
  } catch {
    redirect("/sign-up");
  }

  const { t, locale } = await getT();
  const paidMonth = await livePaidMonthEnd(orgId);
  const paidEndLabel = paidMonth
    ? new Date(paidMonth.endsAt).toLocaleDateString(
        locale === "fr" ? "fr-FR" : "en-GB",
        {
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        },
      )
    : null;

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <PageHeader
        size="console"
        lede={
          paidMonth
            ? t("dash.redeem.ledeActive")
            : t("dash.redeem.ledeInactive")
        }
      />

      {/* ── Paid activation code ─────────────────────────────────────── */}
      {paidMonth ? (
        <Panel
          className="border-success/30 bg-success/5"
          header={
            <span className="flex items-center gap-2 text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              {t("dash.redeem.planActive", {
                plan: paidMonth.planName ?? t("dash.billing.buyName"),
              })}
            </span>
          }
          description={t("dash.redeem.activeDescription", {
            date: paidEndLabel ?? "—",
          })}
        >
          <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
            {t("dash.redeem.goToKeys")}
          </Button>
        </Panel>
      ) : (
        <Panel
          header={t("dash.redeem.activateTitle")}
          description={t("dash.redeem.activateDescription")}
        >
          <ActivationCodeForm />
        </Panel>
      )}

    </div>
  );
}
