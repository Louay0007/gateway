import type { Metadata } from "next";
import Link from "next/link";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import FaqSection from "@/components/marketing/faq-section";
import { faqItemsFor } from "@/lib/content/faq";
import { faqPageJsonLd, jsonLdScript } from "@/lib/seo/json-ld";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("faq.meta.title"),
    description: t("faq.meta.description"),
    alternates: { canonical: "/faq" },
  };
}

/**
 * /faq — the standalone FAQ.
 *
 * The same `FaqSection` the landing page renders, so there is exactly one
 * copy of every answer. The footer linked here and the route did not exist,
 * which is the shape of promise this page closes.
 *
 * Landing keeps its embedded section (it sells); this page exists so a
 * link labelled "FAQ" resolves and so the answers have a stable URL to be
 * linked from support replies.
 */
export default async function FaqPage() {
  const { t, locale } = await getT();
  const items = faqItemsFor(locale);

  return (
    <>
      {/* FAQPage — the answers, so an answer engine can quote them directly
          instead of paraphrasing the page. Built from the same items the
          section renders, in the visitor's locale. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(faqPageJsonLd(items)) }}
      />
      <SiteNav active="FAQ" />
      <main className="pt-16">
        <FaqSection />
        <div className="border-t border-mkt-line bg-mkt-bg py-12">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 lg:px-8">
            <p className="text-sm text-mkt-muted">
              {t("faq.unsure")}
            </p>
            <div className="flex flex-wrap gap-3 text-sm">
              <Link
                href="/pricing"
                className="font-medium text-mkt-accent underline underline-offset-4"
              >
                {t("faq.comparePlans")}
              </Link>
              <Link
                href="/contact"
                className="font-medium text-mkt-accent underline underline-offset-4"
              >
                {t("faq.askDirectly")}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <ZainoFooter />
    </>
  );
}
