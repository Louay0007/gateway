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
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Legal Notice",
  description:
    "Legal notice (mentions légales) for Zaino AI: publisher, company status before incorporation, host, and contact details.",
  alternates: { canonical: "/legal" },
};

/**
 * /legal — the legal notice (mentions légales).
 *
 * The company is NOT incorporated yet, so the page must not invent an RC
 * number, a matricule fiscal or a registered address. It states the
 * pre-incorporation status plainly and lists those identifiers as pending,
 * so the page is accurate today and has a fixed place to hold them once the
 * SUARL exists.
 */
const IDENTIFIERS = [
  {
    label: "Legal name",
    value: "Zaino AI (project name; company name reserved at incorporation)",
  },
  { label: "Legal form", value: "Not yet incorporated — formation of a Tunisian SUARL is in progress" },
  { label: "Registre de commerce (RC)", value: "Pending incorporation" },
  { label: "Matricule fiscal", value: "Pending incorporation" },
  { label: "Registered office", value: "Pending incorporation — based in Rades Meliane, Ben Arous, Tunisia" },
] as const;

const PENDING = new Set([
  "Registre de commerce (RC)",
  "Matricule fiscal",
  "Registered office",
]);

export default function LegalPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Legal Notice", path: "/legal" },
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
              eyebrow="Legal · Mentions légales"
              title="Legal Notice"
              lede="Who publishes this site, the status of the company behind it, where it is hosted, and how to reach the publisher."
            />
            <p className="mt-4 text-sm text-muted-foreground">
              Last updated: December 24, 2026
            </p>
          </div>
        </section>

        <section className="py-10 sm:py-14">
          <div className="mx-auto grid w-full max-w-4xl gap-6 px-4 sm:px-6 lg:px-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="size-4 text-muted-foreground" aria-hidden />
                  Publisher
                </CardTitle>
                <CardDescription>
                  Zaino AI is published by its founder as an individual, before
                  incorporation of the Tunisian company.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm">
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="text-muted-foreground">Publication director</dt>
                    <dd className="font-medium text-foreground">Louay Rjili, Founder</dd>
                  </div>
                  <Separator />
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="text-muted-foreground">Email</dt>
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
                    <dt className="text-muted-foreground">Phone / WhatsApp</dt>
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
                      Location
                    </dt>
                    <dd className="font-medium text-foreground">
                      Rades Meliane, Ben Arous, Tunisia
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="size-4 text-muted-foreground" aria-hidden />
                  Company status and legal identifiers
                </CardTitle>
                <CardDescription>
                  Zaino AI is not yet an incorporated company. No registre de
                  commerce number or matricule fiscal exists at this time; the
                  fields below will be completed after registration.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm">
                  {IDENTIFIERS.map(({ label, value }, index) => (
                    <div key={label}>
                      {index > 0 ? <Separator className="mb-3" /> : null}
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="flex items-center gap-2 font-medium text-foreground">
                          {value}
                          {PENDING.has(label) ? (
                            <Badge variant="outline">Pending</Badge>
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
                  Hosting
                </CardTitle>
                <CardDescription>
                  The website, API gateway and portal database are hosted on
                  infrastructure provided by FelCloud, a Tunisian cloud host.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="size-4 text-muted-foreground" aria-hidden />
                  Legal and data-protection enquiries
                </CardTitle>
                <CardDescription>
                  For legal questions, send a message to the publisher at{" "}
                  <a
                    href="mailto:team@zaino-ai.com"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    team@zaino-ai.com
                  </a>
                  . Personal data is handled as described in the{" "}
                  <Link
                    href="/privacy"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    Privacy Policy
                  </Link>
                  ; the service terms are in the{" "}
                  <Link
                    href="/terms"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    Terms of Service
                  </Link>
                  .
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
