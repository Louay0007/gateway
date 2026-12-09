"use client";

/**
 * PaymentMethodDialog — what a plan click turns into.
 *
 * TWO WAYS, NOT TWO RAILS. A card is charged here; anything else is a
 * conversation with a human. The manual-transfer rail that used to sit
 * beside the card is retired from the customer surface: it asked a customer
 * to leave the site, transfer by hand, upload a receipt and wait for a staff
 * member — and every one of those steps was ours to maintain rather than
 * Dodo's.
 *
 * The manual path still EXISTS, as staff action (`grantPlan`) and as staff
 * history (`payments_d17`), because a Tunisian buyer whose card will not
 * clear a foreign charge is the customer that rail was built for. What
 * changed is who runs it: a WhatsApp message rather than a proof form.
 *
 * Confirm posts /api/checkout with `method:"dodo"` and REPLACES this dialog
 * with Dodo's hosted checkout — a new document, so a full-window navigation
 * (not the client router) is what carries the customer out.
 */

import * as React from "react";
import Image from "next/image";
import { CreditCard } from "lucide-react";
import { WhatsAppIcon } from "@/assets/icons/whatsapp";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PlanSummary } from "@/lib/billing/state";
import { formatPlanPrice, tndPrice } from "@/lib/dashboard/format";
import { whatsappLink } from "@/lib/whatsapp";
import { toast } from "sonner";

/** The conversation for a plan, already naming the plan. */
export function whatsappHref(plan: PlanSummary | null): string {
  const planName = plan?.name ?? "a plan";
  return whatsappLink(`Hello Zaino, I would like to pay for ${planName} by transfer.`);
}

interface PaymentMethodDialogProps {
  /** The plan under checkout; null when the dialog is closed. */
  plan: PlanSummary | null;
  onDismiss: () => void;
}

export function PaymentMethodDialog({ plan, onDismiss }: PaymentMethodDialogProps) {
  const [busy, setBusy] = React.useState(false);

  const listCents = plan?.promo?.priceCents ?? plan?.priceCents ?? 0;
  const originalCents = plan?.promo ? plan.promo.originalPriceCents : plan?.priceCents ?? 0;

  async function payByCard() {
    if (!plan) return;
    setBusy(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          planCode: plan.code,
          method: "dodo",
          // See BillingView.beginCheckout: the returning customer must land
          // in the shell that asked.
          returnPath: window.location.pathname + window.location.search,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { checkoutUrl?: string; error?: { message?: string } }
        | null;
      if (!res.ok || !data?.checkoutUrl) {
        throw new Error(data?.error?.message ?? "Checkout could not be started.");
      }
      window.location.assign(data.checkoutUrl);
    } catch (e) {
      setBusy(false);
      // The dialog stays open: the failure is usually transient (rate limit,
      // an unverified address), and the alternative to the card is the
      // WhatsApp button still on screen.
      toast.error(e instanceof Error ? e.message : "Checkout could not be started.");
    }
  }

  return (
    <Dialog open={plan !== null} onOpenChange={(open) => !open && onDismiss()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>How would you like to pay?</DialogTitle>
          <DialogDescription>
            {plan ? `${plan.name}, charged monthly.` : ""}
          </DialogDescription>
        </DialogHeader>

        {plan ? (
          <div className="grid gap-4">
            {/* The price, from the catalog's own numbers — never a
                conversion between the dollar and the dinar figure. */}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold">
                {formatPlanPrice(listCents, plan.priceTndMillimes)}
              </span>
              <span className="text-muted-foreground">/month</span>
              {plan.promo ? (
                <span className="text-muted-foreground line-through">
                  was {formatPlanPrice(originalCents, plan.priceTndMillimes)}
                </span>
              ) : null}
            </div>

            {/* Card — the default, and the only self-serve path. */}
            <div className="grid gap-3 rounded-md border p-3">
              <div className="flex items-start gap-3">
                <CreditCard className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-medium">Card</p>
                  <p className="text-xs leading-snug text-muted-foreground">
                    Visa, Mastercard, Apple Pay and Google Pay, in US dollars.
                  </p>
                </div>
              </div>
              <p className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground">
                You will continue to Dodo&#39;s secure checkout and pay{" "}
                <strong className="text-foreground">
                  {formatPlanPrice(listCents, null)}
                </strong>
                {plan.promo ? (
                  <>
                    {" "}
                    — {plan.promo.percentOff}% off the first month, through 31 December
                  </>
                ) : null}
                .
              </p>
              <Button
                className="bg-success text-white hover:bg-success/90"
                disabled={busy}
                onClick={() => void payByCard()}
              >
                {busy ? "Opening checkout…" : "Continue to card payment"}
              </Button>
            </div>

            {/* Transfer — a conversation, not a form. */}
            <div className="grid gap-3 rounded-md border p-3">
              <div className="flex items-start gap-3">
                <WhatsAppIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">Transfer or invoice</p>
                  <p className="text-xs leading-snug text-muted-foreground">
                    No card that clears abroad, or you need a company invoice?
                    Message us and we will take a transfer.
                  </p>
                </div>
              </div>
              <p className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground">
                Agreed in a message, activated by hand — usually within hours.{" "}
                {plan.priceTndMillimes ? (
                  <>
                    The transfer is{" "}
                    <strong className="text-foreground">{tndPrice(plan.priceTndMillimes)}</strong>{" "}
                    in dinars.
                  </>
                ) : null}
              </p>
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a href={whatsappHref(plan)} target="_blank" rel="noopener noreferrer" />
                }
              >
                {`Message us about ${plan.name}`}
              </Button>
            </div>

            <div className="flex justify-end">
              <DialogClose render={<Button variant="ghost" disabled={busy} />}>
                Cancel
              </DialogClose>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No plan selected.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
