import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin, Server, UserRound, Wallet } from "lucide-react";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Separator } from "@/components/ui/separator";
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo/json-ld";
import { getT } from "@/lib/i18n/server";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("legal.meta.title"),
    description: t("legal.meta.description"),
    alternates: { canonical: "/legal" },
  };
}

/**
 * /legal — the legal notice (mentions légales).
 *
 * The company is NOT incorporated yet, so the page must not invent an RC
 * number, a matricule fiscal or a registered address. It states the
 * pre-incorporation status plainly and lists those identifiers as pending,
 * so the page is accurate today and has a fixed place to hold them once the
 * SUARL exists.
 */
const IDENTIFIER_KEYS = [
  { key: "legalName", pending: false },
  { key: "legalForm", pending: false },
  { key: "rc", pending: true },
  { key: "mf", pending: true },
  { key: "office", pending: true },
] as const;

export default async function LegalPage() {
  const { t } = await getT();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: t("common.home"), path: "/" },
              { name: t("legal.meta.title"), path: "/legal" },
            ]),
          ),
        }}
      />
      <div className="light-surface">
        <SiteNav />
      </div>
      <main className="bg-background pt-16">
        <section className="border-b border-border py-14 sm:py-20">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
            <PageHeader
              eyebrow={t("legal.eyebrow")}
              title={t("legal.title")}
              lede={t("legal.lede")}
            />
            <p className="mt-4 text-sm text-muted-foreground">
              {t("common.lastUpdated", { date: t("legal.updated") })}
            </p>
          </div>
        </section>

        <section className="py-10 sm:py-14">
          <div className="mx-auto grid w-full max-w-4xl gap-6 px-4 sm:px-6 lg:px-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="size-4 text-muted-foreground" aria-hidden />
                  {t("legal.publisher.title")}
                </CardTitle>
                <CardDescription>{t("legal.publisher.description")}</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm">
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="text-muted-foreground">{t("legal.publisher.directorLabel")}</dt>
                    <dd className="font-medium text-foreground">{t("legal.publisher.directorValue")}</dd>
                  </div>
                  <Separator />
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="text-muted-foreground">{t("legal.publisher.emailLabel")}</dt>
                    <dd>
                      <a
                        href="mailto:team@zaino-ai.com"
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        team@zaino-ai.com
                      </a>
                    </dd>
                  </div>
                  <Separator />
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="text-muted-foreground">{t("legal.publisher.phoneLabel")}</dt>
                    <dd>
                      <a
                        href={whatsappLink()}
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        {WHATSAPP_DISPLAY}
                      </a>
                    </dd>
                  </div>
                  <Separator />
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="flex items-center gap-1.5 text-muted-foreground">
                      <MapPin className="size-3.5" aria-hidden />
                      {t("legal.publisher.locationLabel")}
                    </dt>
                    <dd className="font-medium text-foreground">
                      {t("legal.publisher.locationValue")}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="size-4 text-muted-foreground" aria-hidden />
                  {t("legal.identifiers.title")}
                </CardTitle>
                <CardDescription>{t("legal.identifiers.description")}</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm">
                  {IDENTIFIER_KEYS.map(({ key, pending }, index) => (
                    <div key={key}>
                      {index > 0 ? <Separator className="mb-3" /> : null}
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                        <dt className="text-muted-foreground">
                          {t(`legal.identifiers.${key}.label`)}
                        </dt>
                        <dd className="flex items-center gap-2 font-medium text-foreground">
                          {t(`legal.identifiers.${key}.value`)}
                          {pending ? (
                            <Badge variant="outline">{t("legal.identifiers.pending")}</Badge>
                          ) : null}
                        </dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="size-4 text-muted-foreground" aria-hidden />
                  {t("legal.hosting.title")}
                </CardTitle>
                <CardDescription>{t("legal.hosting.description")}</CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="size-4 text-muted-foreground" aria-hidden />
                  {t("legal.enquiries.title")}
                </CardTitle>
                <CardDescription>
                  {t("legal.enquiries.body1")}
                  <a
                    href="mailto:team@zaino-ai.com"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    team@zaino-ai.com
                  </a>
                  {t("legal.enquiries.body2")}
                  <Link
                    href="/privacy"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    {t("legal.enquiries.privacy")}
                  </Link>
                  {t("legal.enquiries.body3")}
                  <Link
                    href="/terms"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    {t("legal.enquiries.terms")}
                  </Link>
                  {t("legal.enquiries.body4")}
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>
      </main>
      <ZainoFooter />
    </>
  );
}
