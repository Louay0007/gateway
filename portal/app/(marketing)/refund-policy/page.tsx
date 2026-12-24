import type { Metadata } from "next";

import SiteNav from '@/components/marketing/site-nav';
import ZainoFooter from "@/components/marketing/zaino-footer";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("refund.meta.title"),
    description: t("refund.meta.description"),
    alternates: { canonical: "/refund-policy" },
  };
}

/**
 * /refund-policy — the cancellation and refund terms.
 *
 * WHY THIS PAGE EXISTS. The Terms say usage is non-refundable and a customer
 * can cancel; neither is a policy a buyer can act on. Before charging a card
 * or taking a transfer, a customer looks for two facts: "how do I stop this"
 * and "do I get my money back". Both are answered here, in the order they are
 * asked, and every statement matches what the code actually does —
 * `POST /api/subscription/cancel` (at-period-end vs immediate), the
 * `expire_subscriptions` job, and the two ways money arrives (a card charge
 * through the payment processor, or a transfer agreed with a person). A policy
 * the billing code contradicts is worse than none.
 */
export default async function RefundPolicyPage() {
  const { t } = await getT();

  return (
    <>
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background py-16 sm:py-24">
        <article className="mx-auto max-w-3xl px-4 lg:px-8">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t("refund.title")}
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            {t("common.lastUpdated", { date: t("refund.updated") })}
          </p>

          <div className="prose prose-gray mt-10 max-w-none text-muted-foreground">
            <Section title={t("refund.s1.title")}>
              <p>
                {t("refund.s1.body1")}
                <a href="/dashboard/billing" className="text-foreground underline-offset-4 hover:underline">
                  {t("refund.s1.billingLink")}
                </a>
                {t("refund.s1.body2")}
              </p>
            </Section>

            <Section title={t("refund.s2.title")}>
              <p>{t("refund.s2.body1")}</p>
              <p>{t("refund.s2.body2")}</p>
            </Section>

            <Section title={t("refund.s3.title")}>
              <p>{t("refund.s3.body")}</p>
            </Section>

            <Section title={t("refund.s4.title")}>
              <p>{t("refund.s4.body1")}</p>
              <p>{t("refund.s4.body2")}</p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>{t("refund.s4.li1.strong")}</strong>
                  {t("refund.s4.li1.body")}
                </li>
                <li>
                  <strong>{t("refund.s4.li2.strong")}</strong>
                  {t("refund.s4.li2.body")}
                </li>
                <li>
                  <strong>{t("refund.s4.li3.strong")}</strong>
                  {t("refund.s4.li3.body")}
                </li>
              </ul>
              <p>{t("refund.s4.body3")}</p>
            </Section>

            <Section title={t("refund.s5.title")}>
              <p>
                <strong>{t("refund.s5.strong")}</strong>
                {t("refund.s5.body")}
              </p>
            </Section>

            <Section title={t("refund.s6.title")}>
              <p>
                {t("refund.s6.body1")}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
                </a>
                {t("refund.s6.body2")}
              </p>
            </Section>

            <Section title={t("refund.s7.title")}>
              <p>{t("refund.s7.body")}</p>
            </Section>

            <Section title={t("refund.s8.title")}>
              <p>
                {t("refund.s8.body1")}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
                </a>
                {t("refund.s8.body2")}
                <a href="/terms" className="text-foreground underline-offset-4 hover:underline">
                  {t("refund.s8.terms")}
                </a>
                {t("refund.s8.body3")}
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
