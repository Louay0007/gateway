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

export const metadata: Metadata = { title: "Redeem a Code" };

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

  const paidMonth = await livePaidMonthEnd(orgId);
  const paidEndLabel = paidMonth
    ? new Date(paidMonth.endsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <PageHeader
        size="console"
        lede={
          paidMonth
            ? "Your plan is active. Keep an activation code for your next month."
            : "Have a code? An activation code from your WhatsApp purchase starts one month of Zaino Pro or Zaino Max."
        }
      />

      {/* ── Paid activation code ─────────────────────────────────────── */}
      {paidMonth ? (
        <Panel
          className="border-success/30 bg-success/5"
          header={
            <span className="flex items-center gap-2 text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              {paidMonth.planName ?? "Plan"} is active
            </span>
          }
          description={`Active until ${paidEndLabel}. A new activation code can be applied after that date — one applied earlier would be refused and kept for your next month.`}
        >
          <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
            Go to API keys
          </Button>
        </Panel>
      ) : (
        <Panel
          header="Activate your plan"
          description="Paste the activation code you received on WhatsApp. It works once, starts your month now, and lasts one month from today. Only the account owner can apply it, and your email must be confirmed."
        >
          <ActivationCodeForm />
        </Panel>
      )}

    </div>
  );
}
