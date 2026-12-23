import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";

import { auth } from "@/auth";
import { requireActiveOrg } from "@/lib/auth/authorize";
import { RedeemForm } from "@/components/trial/redeem-form";
import { ActivationCodeForm } from "@/components/dashboard/activation-code-form";
import { getTrialStatus, hasRedeemableTrialCode } from "@/lib/trial/service";
import { livePaidMonthEnd } from "@/lib/activation-codes/service";
import { compact } from "@/lib/dashboard/format";
import { whatsappPlanLink } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/dashboard/panel";

export const metadata: Metadata = { title: "Redeem a Code" };

/**
 * /dashboard/redeem — apply a code.
 *
 * TWO KINDS OF CODE, TWO CARDS:
 *
 *   1. Activation code (0073) — a Zaino Pro or Zaino Max paid MONTH bought
 *      over WhatsApp. Staff sends the single-use `ZN-PRO-…` code after
 *      payment; applying it starts one month at that moment.
 *   2. Trial code (0017) — a promotional free trial on the hidden `trial`
 *      plan. Unchanged behaviour.
 *
 * The activation card is hidden while a paid month is still running: a code
 * applied then is refused (409) and kept for the next month, so the card
 * says so instead of offering a form that cannot succeed.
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

  const [trial, campaignEndedRaw, paidMonth] = await Promise.all([
    getTrialStatus(orgId),
    hasRedeemableTrialCode(),
    livePaidMonthEnd(orgId),
  ]);
  const campaignEnded = !campaignEndedRaw;
  const paidEndLabel = paidMonth
    ? new Date(paidMonth.endsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6">
      <PageHeader
        size="console"
        lede={
          paidMonth
            ? "Your plan is active. Keep an activation code for your next month; a trial code still works below."
            : "Have a code? An activation code from your WhatsApp purchase starts one month of Zaino Pro or Zaino Max. A trial code unlocks a free trial."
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
          header={
            <span className="flex items-center gap-2">
              <KeyRound className="size-4" aria-hidden />
              Activate your plan
            </span>
          }
          description="Paste the activation code you received on WhatsApp. It works once, starts your month now, and lasts one month from today. Only the account owner can apply it, and your email must be confirmed."
        >
          <ActivationCodeForm />
        </Panel>
      )}

      {/* ── Trial code (existing) ────────────────────────────────────── */}
      {trial?.active ? (
        <Panel
          className="border-success/30 bg-success/5"
          header={
            <span className="flex items-center gap-2 text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              Trial active
            </span>
          }
          description={`Expires ${new Date(trial.expiresAt!).toLocaleDateString("en-TN", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}.`}
        >
          <div className="grid gap-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">Days remaining</dt>
                <dd className="font-medium tabular-nums">
                  {trial.daysRemaining} day{trial.daysRemaining !== 1 ? "s" : ""}
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">Token allowance</dt>
                <dd className="font-medium tabular-nums">
                  {/* 0049: the partner trial has no token pool at all — an
                      empty token_limits map is how "unlimited" is stored.
                      Summing it would print "0 shared tokens", the opposite
                      of the grant. */}
                  {trial.tokens === null ? "Unlimited" : compact(trial.tokens)}
                </dd>
              </div>
            </dl>
            <div>
              <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
                Go to API keys
              </Button>
            </div>
          </div>
        </Panel>
      ) : (
        <>
          <Panel
            header="Enter a trial code"
            description="Paste the trial code you received and redeem it."
          >
            <RedeemForm />
          </Panel>

          {campaignEnded ? (
            <Panel
              className="border-warning/30 bg-warning/5"
              header={
                <span className="flex items-center gap-2 text-warning">
                  <AlertCircle className="size-4" aria-hidden />
                  No trial campaign running
                </span>
              }
              description="The free trial campaign has ended. A paid plan is the way in now."
            >
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={
                  <a href={whatsappPlanLink()} target="_blank" rel="noopener noreferrer" />
                }
              >
                Buy a plan on WhatsApp
              </Button>
            </Panel>
          ) : null}
        </>
      )}
    </div>
  );
}
