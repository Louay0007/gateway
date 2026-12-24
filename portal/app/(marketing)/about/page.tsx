import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  Mail,
  MapPin,
  ShieldCheck,
  UserRound,
  Wallet,
} from "lucide-react";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo/json-ld";
import { getT } from "@/lib/i18n/server";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("about.meta.title"),
    description: t("about.meta.description"),
    alternates: { canonical: "/about" },
  };
}

/**
 * /about — who runs Zaino AI, where it is, and its company status.
 *
 * A public-funding reviewer opens this page first. The status card is
 * deliberately plain: the company is NOT yet incorporated, and the page
 * says so rather than implying a registered entity through omission. The
 * copy is the same set of facts the Startup Act dossier uses.
 */
export default async function AboutPage() {
  const { t } = await getT();

  const facts = [
    {
      icon: Building2,
      title: t("about.fact.status.title"),
      body: t("about.fact.status.body"),
    },
    {
      icon: UserRound,
      title: t("about.fact.founder.title"),
      body: t("about.fact.founder.body"),
    },
    {
      icon: MapPin,
      title: t("about.fact.location.title"),
      body: t("about.fact.location.body"),
    },
    {
      icon: Wallet,
      title: t("about.fact.what.title"),
      body: t("about.fact.what.body"),
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: t("common.home"), path: "/" },
              { name: t("about.meta.title"), path: "/about" },
            ]),
          ),
        }}
      />
      <SiteNav active="About" />
      <main className="pt-16">
        <section className="border-b border-border bg-background py-14 sm:py-20">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <PageHeader
              eyebrow={t("about.eyebrow")}
              title="Zaino AI"
              lede={t("about.lede")}
            />
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{t("about.badge.preIncorporation")}</Badge>
              <Badge variant="outline">{t("about.badge.founded")}</Badge>
            </div>
          </div>
        </section>

        <section className="bg-background py-12 sm:py-16">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-4 sm:grid-cols-2">
              {facts.map(({ icon: Icon, title, body }) => (
                <Card key={title}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Icon className="size-4 text-muted-foreground" aria-hidden />
                      {title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="leading-relaxed">{body}</CardDescription>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border bg-background py-12 sm:py-16">
          <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:px-8">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  {t("about.status.heading")}
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {t("about.status.body1")}
                <Link
                  href="/legal"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  {t("about.status.legalNotice")}
                </Link>
                {t("about.status.body2")}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {t("about.status.body3")}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button nativeButton={false} render={<Link href="/pricing" />}>
                  {t("about.status.seePlans")}
                </Button>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/legal" />}
                >
                  {t("about.status.readLegal")}
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
                <Mail className="size-4 text-muted-foreground" aria-hidden />
                {t("about.contact.heading")}
              </h2>
              <ul className="mt-4 grid gap-3 text-sm text-muted-foreground">
                <li>
                  {t("about.contact.email")}{" "}
                  <a
                    href="mailto:team@zaino-ai.com"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    team@zaino-ai.com
                  </a>
                </li>
                <li>
                  {t("about.contact.whatsapp")}{" "}
                  <a
                    href={whatsappLink()}
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    {WHATSAPP_DISPLAY}
                  </a>
                </li>
                <li>
                  {t("about.contact.support")}{" "}
                  <Link
                    href="/contact"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    {t("about.contact.contactPage")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>
      <ZainoFooter />
    </>
  );
}
