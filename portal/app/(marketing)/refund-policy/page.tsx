import type { Metadata } from "next";

import SiteNav from '@/components/marketing/site-nav';
import ZainoFooter from "@/components/marketing/zaino-footer";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description:
    "How to cancel a Zaino AI plan, what happens to access and your token pool at period end, and when a refund is available.",
  alternates: { canonical: "/refund-policy" },
};

/**
 * /refund-policy — the cancellation and refund terms.
 *
 * WHY THIS PAGE EXISTS. The Terms say usage is non-refundable and a customer
 * can cancel; neither is a policy a buyer can act on. Before charging a card
 * or taking a D17 transfer, a customer looks for two facts: "how do I stop
 * this" and "do I get my money back". Both are answered here, in the order
 * they are asked, and every statement matches what the code actually does —
 * `POST /api/subscription/cancel` (at-period-end vs immediate), the
 * `expire_subscriptions` job, and the two payment rails (Dodo card, D17
 * transfer). A policy the billing code contradicts is worse than none.
 */
export default function RefundPolicyPage() {
  return (
    <>
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background py-16 sm:py-24">
        <article className="mx-auto max-w-3xl px-4 lg:px-8">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">Last updated: December 4, 2026</p>

          <div className="prose prose-gray mt-10 max-w-none text-muted-foreground">
            <Section title="1. Cancel anytime">
              <p>
                You can cancel your subscription at any time from{" "}
                <a href="/dashboard/billing" className="text-foreground underline-offset-4 hover:underline">
                  Dashboard → Billing
                </a>
                . There is no cancellation fee and no minimum term. Cancellation is available to the
                account owner and takes effect as described below.
              </p>
            </Section>

            <Section title="2. When cancellation takes effect">
              <p>
                Cancelling sets your plan to end at the close of the period you have already paid
                for. Your access, token pool and API keys keep working until that date; nothing is
                cut early. On the period-end date the subscription expires and further inference
                calls return a limit-reached error until you subscribe again.
              </p>
              <p>
                If you ask us to cancel immediately instead, access is cut at once and the
                remaining days of the current period are forfeited — there is no partial refund for
                the unused balance. We default to end-of-period precisely so cancelling never costs
                you days you already paid for.
              </p>
            </Section>

            <Section title="3. What happens to your data and keys">
              <p>
                Your API keys are not deleted on cancellation; they are cut to zero budget and stay
                in place so that re-subscribing restores access instantly. Your account, history and
                settings remain available read-only. Deleting your account is a separate action and
                is covered by the Privacy Policy.
              </p>
            </Section>

            <Section title="4. Refunds — usage is non-refundable">
              <p>
                Because inference costs are incurred the moment a request is served, token usage
                already consumed is not refundable. This is the rule in the Terms of Service, and it
                applies to both payment rails.
              </p>
              <p>
                A refund may be issued, at our discretion, in these cases:
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>A duplicate charge.</strong> If you were billed more than once for the
                  same period — a double submit, a retried card, or a second subscription created in
                  error — the duplicate is refunded in full.
                </li>
                <li>
                  <strong>Charged but not provisioned.</strong> If a payment succeeded and your plan
                  did not activate within 24 hours, and we cannot activate it, the payment is
                  refunded in full.
                </li>
                <li>
                  <strong>First-period billing error.</strong> If you were charged for a period you
                  did not intend to start and have consumed no meaningful usage, contact us within
                  7 days; we will review and generally refund.
                </li>
              </ul>
              <p>
                Refunds are never issued for usage consumed, for periods already elapsed, or for a
                cancellation you chose to make effective immediately. Asking for a refund does not
                by itself cancel the subscription.
              </p>
            </Section>

            <Section title="5. How refunds are processed, by rail">
              <p>
                <strong>Card payments (Dodo).</strong> Dodo is the merchant of record for card
                payments. An approved refund is returned to the original card, typically within 5–10
                business days depending on your bank. Taxes collected on the original charge are
                refunded with it.
              </p>
              <p>
                <strong>D17 transfers (Tunisia).</strong> D17 payments are a bank transfer at La
                Poste, not a card charge. An approved refund is issued by transfer back to the
                account the payment came from; because it is a manual transfer, allow up to 14 days
                for it to land.
              </p>
            </Section>

            <Section title="6. How to request a refund">
              <p>
                Email{" "}
                <a href="mailto:contact.zaino.ai@gmail.com" className="text-foreground underline-offset-4 hover:underline">
                  contact.zaino.ai@gmail.com
                </a>{" "}
                with your account email, the plan, the approximate date of the charge, and the
                reference from your receipt. We reply within two business days. Approved refunds are
                issued to the original payment method only.
              </p>
            </Section>

            <Section title="7. Price changes and renewals">
              <p>
                Subscriptions renew automatically at the price shown on your plan until you cancel.
                If we change a plan&apos;s price, existing subscribers keep their current price until
                the end of the period already paid, and are told before the new price applies. You
                may cancel before a renewal at any time without penalty.
              </p>
            </Section>

            <Section title="8. Contact">
              <p>
                Questions about this policy? Email{" "}
                <a href="mailto:contact.zaino.ai@gmail.com" className="text-foreground underline-offset-4 hover:underline">
                  contact.zaino.ai@gmail.com
                </a>
                . This policy forms part of our{" "}
                <a href="/terms" className="text-foreground underline-offset-4 hover:underline">
                  Terms of Service
                </a>
                .
              </p>
            </Section>
          </div>
        </article>
      </main>
      <ZainoFooter />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <div className="mt-2 [&>p]:leading-relaxed [&>ul]:mt-2">{children}</div>
    </section>
  );
}
