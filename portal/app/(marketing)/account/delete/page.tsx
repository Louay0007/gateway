import type { Metadata } from "next";
import Link from "next/link";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("accountDelete.meta.title"),
    description: t("accountDelete.meta.description"),
    alternates: { canonical: "/account/delete" },
    // A deletion page is not a landing page. Keeping it out of the index
    // stops it competing with the product pages for "delete account" queries
    // while still being reachable by the exact URL both stores link to.
    robots: { index: false, follow: true },
  };
}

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
export default async function AccountDeletePage() {
  const { t } = await getT();

  return (
    <>
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background py-16 sm:py-24">
        <article className="mx-auto max-w-3xl px-4 lg:px-8">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t("accountDelete.title")}
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            {t("accountDelete.lede")}
          </p>

          <div className="prose prose-gray mt-10 max-w-none text-muted-foreground">
            <Section title={t("accountDelete.s1.title")}>
              <p>
                {t("accountDelete.s1.body1")}
                <strong>{t("accountDelete.s1.settingsPath")}</strong>
                {t("accountDelete.s1.body2")}
                <strong>{t("accountDelete.s1.deleteAccount")}</strong>
                {t("accountDelete.s1.body3")}
              </p>
            </Section>

            <Section title={t("accountDelete.s2.title")}>
              <p>
                {t("accountDelete.s2.body1")}
                <Link href="/dashboard/settings?tab=danger" className="underline">
                  {t("accountDelete.s2.settingsLink")}
                </Link>
                {t("accountDelete.s2.body2")}
              </p>
              <p className="mt-3">
                {t("accountDelete.s2.body3")}
                <a href="mailto:support@zaino-ai.com" className="underline">
                  support@zaino-ai.com
                </a>
                {t("accountDelete.s2.body4")}
              </p>
            </Section>

            <Section title={t("accountDelete.s3.title")}>
              <ul className="list-disc space-y-2 pl-5">
                <li>{t("accountDelete.s3.li1")}</li>
                <li>{t("accountDelete.s3.li2")}</li>
                <li>{t("accountDelete.s3.li3")}</li>
                <li>{t("accountDelete.s3.li4")}</li>
                <li>{t("accountDelete.s3.li5")}</li>
                <li>{t("accountDelete.s3.li6")}</li>
              </ul>
            </Section>

            <Section title={t("accountDelete.s4.title")}>
              <p>{t("accountDelete.s4.body")}</p>
            </Section>

            <Section title={t("accountDelete.s5.title")}>
              <p>{t("accountDelete.s5.body")}</p>
            </Section>

            <Section title={t("accountDelete.s6.title")}>
              <p>{t("accountDelete.s6.body")}</p>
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
