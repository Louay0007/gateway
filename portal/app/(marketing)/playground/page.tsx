import type { Metadata } from "next";
import Link from "next/link";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { Playground } from "@/components/playground/playground";
import { currentUser } from "@/lib/auth/authorize";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("playground.meta.title"),
    description: t("playground.meta.description"),
    alternates: { canonical: "/playground" },
  };
}

/**
 * /playground — the highest-intent page on any model API.
 *
 * The visitor's own key is the feature, not a limitation. A playground that
 * bills a shared demo key can only show estimated cost; one that runs on the
 * visitor's key shows the ledger number, and that number landing in their
 * own usage is the product proving itself.
 *
 * `force-dynamic` because of `currentUser()`: the signed-in variant offers a
 * link to the keys page, and a prerendered page would bake in the
 * signed-out copy.
 */
export const dynamic = "force-dynamic";

export default async function PlaygroundPage() {
  const user = await currentUser();
  const { t } = await getT();

  return (
    <>
      <SiteNav active="Playground" />
      <main className="pt-16">
        <section className="border-b border-border bg-background py-14 sm:py-20">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
            <p className="text-sm font-medium text-muted-foreground">{t("playground.eyebrow")}</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              {t("playground.title")}
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
              {t("playground.lede")}
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              {t("playground.needKey")}{" "}
              <Link
                href={user ? "/dashboard/keys" : "/sign-up"}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {user ? t("playground.openKeys") : t("playground.createAccount")}
              </Link>
              {user ? "." : t("playground.createAccountAfter")}
            </p>
          </div>
        </section>

        <section className="bg-background py-10 sm:py-14">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
            <Playground signedIn={Boolean(user)} />
          </div>
        </section>
      </main>
      <ZainoFooter />
    </>
  );
}
