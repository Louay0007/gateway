import type { Metadata } from "next";

import SiteNav from '@/components/marketing/site-nav';
import ZainoFooter from "@/components/marketing/zaino-footer";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("terms.meta.title"),
    description: t("terms.meta.description"),
    alternates: { canonical: "/terms" },
  };
}

export default async function TermsPage() {
  const { t } = await getT();

  return (
    <>
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background py-16 sm:py-24">
        <article className="mx-auto max-w-3xl px-4 lg:px-8">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t("terms.title")}
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            {t("common.lastUpdated", { date: t("terms.updated") })}
          </p>

          <div className="prose prose-gray mt-10 max-w-none text-muted-foreground">
            <Section title={t("terms.s1.title")}>
              <p>{t("terms.s1.body")}</p>
            </Section>

            <Section title={t("terms.s2.title")}>
              <p>{t("terms.s2.body")}</p>
            </Section>

            <Section title={t("terms.s3.title")}>
              <p>
                {t("terms.s3.body1")}
                <a href="/refund-policy"
                className="text-foreground underline-offset-4 hover:underline">{t("terms.s3.refundLink")}</a>
                {t("terms.s3.body2")}
              </p>
            </Section>

            <Section title={t("terms.s4.title")}>
              <p>{t("terms.s4.intro")}</p>
              <ul className="list-disc space-y-2 pl-5">
                <li>{t("terms.s4.li1")}</li>
                <li>{t("terms.s4.li2")}</li>
                <li>{t("terms.s4.li3")}</li>
                <li>{t("terms.s4.li4")}</li>
                <li>{t("terms.s4.li5")}</li>
              </ul>
              <p className="mt-3">{t("terms.s4.outro")}</p>
            </Section>

            <Section title={t("terms.s5.title")}>
              <p>{t("terms.s5.body")}</p>
            </Section>

            <Section title={t("terms.s6.title")}>
              <p>{t("terms.s6.body")}</p>
            </Section>

            <Section title={t("terms.s7.title")}>
              <p>{t("terms.s7.body")}</p>
            </Section>

            <Section title={t("terms.s8.title")}>
              <p>{t("terms.s8.body")}</p>
            </Section>

            <Section title={t("terms.s9.title")}>
              <p>{t("terms.s9.body")}</p>
            </Section>

            <Section title={t("terms.s10.title")}>
              <p>{t("terms.s10.body")}</p>
            </Section>

            <Section title={t("terms.s11.title")}>
              <p>{t("terms.s11.body")}</p>
            </Section>

            <Section title={t("terms.s12.title")}>
              <p>
                {t("terms.s12.legal")}{" "}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
                </a>
                . {t("terms.s12.support")}{" "}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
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
