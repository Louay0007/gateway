import type { Metadata } from "next";
import Link from "next/link";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";

export const metadata: Metadata = {
  title: "Delete your account",
  description:
    "How to permanently delete your Zaino AI account and the data associated with it, from the app or on the web.",
  alternates: { canonical: "/account/delete" },
  // A deletion page is not a landing page. Keeping it out of the index
  // stops it competing with the product pages for "delete account" queries
  // while still being reachable by the exact URL both stores link to.
  robots: { index: false, follow: true },
};

/**
 * /account/delete — the web deletion path both app stores require.
 *
 * WHY THIS PAGE IS PUBLIC: App Store Guideline 5.1.1(v) requires in-app
 * deletion, and Google Play's User Data policy additionally requires a web
 * resource where a person can request deletion. A reviewer opens this URL
 * from the store listing with no session; if it redirected to sign-in they
 * would record the requirement as unmet. So the page renders for anyone,
 * explains the two ways to delete, and only the actual deletion requires a
 * signed-in owner.
 *
 * WHY IT DOES NOT DELETE ANYTHING ITSELF: the destructive call is
 * `POST /api/account/delete`, which needs an owner session and a typed
 * slug. Putting a delete button on a public page would be a CSRF surface
 * and a one-click accident. This page's job is to be findable, honest
 * about what is removed, and to hand off to the authenticated flow.
 */
export default function AccountDeletePage() {
  return (
    <>
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background py-16 sm:py-24">
        <article className="mx-auto max-w-3xl px-4 lg:px-8">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            Delete your account
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            This page explains how to permanently delete your Zaino AI account and the data
            associated with it.
          </p>

          <div className="prose prose-gray mt-10 max-w-none text-muted-foreground">
            <Section title="From the mobile app">
              <p>
                Open <strong>Settings → Zaino Gateway</strong> and tap{" "}
                <strong>Delete account</strong>. You will be asked to confirm twice. The app
                deletes your account and its data immediately and signs you out.
              </p>
            </Section>

            <Section title="From the web">
              <p>
                Sign in to your dashboard and open{" "}
                <Link href="/dashboard/settings?tab=danger" className="underline">
                  Settings → Delete account
                </Link>
                . You will be asked to type your account slug to confirm. Only the account owner
                can delete an account.
              </p>
              <p className="mt-3">
                If you cannot sign in — for example because you no longer have the device you used
                — email{" "}
                <a href="mailto:support@zaino-ai.com" className="underline">
                  support@zaino-ai.com
                </a>{" "}
                from the address on the account and we will delete it for you.
              </p>
            </Section>

            <Section title="What is deleted">
              <ul className="list-disc space-y-2 pl-5">
                <li>Your account and sign-in credentials.</li>
                <li>Every chat and message you created.</li>
                <li>Memories, projects, custom instructions and scheduled prompts.</li>
                <li>Files and images you uploaded as attachments.</li>
                <li>Share links you created.</li>
                <li>API keys issued to your account, which stop working immediately.</li>
              </ul>
            </Section>

            <Section title="What is kept">
              <p>
                Billing records — token counts, amounts and invoice history — are retained because
                tax and accounting rules require them. They contain no message content. An audit
                entry recording that the deletion happened is also kept.
              </p>
            </Section>

            <Section title="Subscriptions">
              <p>
                Deleting your account does not cancel a subscription bought through the App Store
                or Google Play. Cancel it in the store first, or billing will continue even though
                the account is gone.
              </p>
            </Section>

            <Section title="How long it takes">
              <p>
                Deletion from the app or the dashboard is immediate. A request sent by email is
                actioned within 30 days, and we will confirm when it is done.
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
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
