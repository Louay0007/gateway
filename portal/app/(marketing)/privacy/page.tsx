import type { Metadata } from "next";

import SiteNav from '@/components/marketing/site-nav';
import ZainoFooter from "@/components/marketing/zaino-footer";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("privacy.meta.title"),
    description: t("privacy.meta.description"),
    alternates: { canonical: "/privacy" },
  };
}

export default async function PrivacyPage() {
  const { t } = await getT();

  return (
    <>
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background py-16 sm:py-24">
        <article className="mx-auto max-w-3xl px-4 lg:px-8">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t("privacy.title")}
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            {t("common.lastUpdated", { date: t("privacy.updated") })}
          </p>

          <div className="prose prose-gray mt-10 max-w-none text-muted-foreground">
            <Section title={t("privacy.s1.title")}>
              <p>{t("privacy.s1.body1")}</p>
              <p className="mt-3">{t("privacy.s1.body2")}</p>
            </Section>

            <Section title={t("privacy.s2.title")}>
              <ul className="list-disc space-y-2 pl-5">
                <li>{t("privacy.s2.li1")}</li>
                <li>{t("privacy.s2.li2")}</li>
                <li>{t("privacy.s2.li3")}</li>
                <li>{t("privacy.s2.li4")}</li>
              </ul>
            </Section>

            <Section title={t("privacy.s3.title")}>
              <p>{t("privacy.s3.body")}</p>
            </Section>

            <Section title={t("privacy.s4.title")}>
              <p>{t("privacy.s4.body")}</p>
            </Section>

            <Section title={t("privacy.s5.title")}>
              <p>{t("privacy.s5.body")}</p>
            </Section>

            <Section title={t("privacy.s6.title")}>
              <p>
                {t("privacy.s6.body1")}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
                </a>
                {t("privacy.s6.body2")}
              </p>
            </Section>

            <Section title={t("privacy.s7.title")}>
              <p>{t("privacy.s7.body")}</p>
            </Section>

            <Section title={t("privacy.s8.title")}>
              <p>{t("privacy.s8.body")}</p>
            </Section>

            <Section title={t("privacy.s9.title")}>
              <p>
                {t("privacy.s9.body1")}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
                </a>
                {t("privacy.s9.body2")}
                <a href="mailto:team@zaino-ai.com" className="text-foreground underline-offset-4 hover:underline">
                  team@zaino-ai.com
                </a>
                {t("privacy.s9.body3")}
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
      <div className="mt-2 [&>p]:leading-relaxed">{children}</div>
    </section>
  );
}
