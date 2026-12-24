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
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "About",
  description:
    "Zaino AI is a Tunisian API gateway for frontier AI models, operated by its founder while company incorporation is in progress. Founder, location, company status and contact.",
  alternates: { canonical: "/about" },
};

/**
 * /about — who runs Zaino AI, where it is, and its company status.
 *
 * A public-funding reviewer opens this page first. The status card is
 * deliberately plain: the company is NOT yet incorporated, and the page
 * says so rather than implying a registered entity through omission. The
 * copy is the same set of facts the Startup Act dossier uses.
 */
const FACTS = [
  {
    icon: Building2,
    title: "Company status",
    body: "Zaino AI is not yet an incorporated company. Formation of the Tunisian company (SUARL) is in progress; no registre de commerce number or matricule fiscal exists yet.",
  },
  {
    icon: UserRound,
    title: "Founder",
    body: "Zaino AI is founded and operated by Louay Rjili, who leads product and engineering. A small hands-on team supports design, product, marketing, business and technical work.",
  },
  {
    icon: MapPin,
    title: "Location",
    body: "Based in Rades Meliane, Ben Arous, Tunisia. We serve developers in Tunisia and the wider Maghreb remotely.",
  },
  {
    icon: Wallet,
    title: "What we do",
    body: "Zaino AI is an OpenAI- and Anthropic-compatible API gateway: one key, a monthly prompt allowance per plan, and a usage dashboard. Customers pay in Tunisian dinars and arrange paid plans over WhatsApp.",
  },
] as const;

export default function AboutPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "About", path: "/about" },
            ]),
          ),
        }}
      />
      <SiteNav active="About" />
      <main className="pt-16">
        <section className="border-b border-border bg-background py-14 sm:py-20">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <PageHeader
              eyebrow="About"
              title="Zaino AI"
              lede="A Tunisian API gateway that gives developers here the same frontier AI models as their peers abroad — paid locally, in dinars, with usage they can audit."
            />
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Pre-incorporation</Badge>
              <Badge variant="outline">Founded in Tunisia</Badge>
            </div>
          </div>
        </section>

        <section className="bg-background py-12 sm:py-16">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-4 sm:grid-cols-2">
              {FACTS.map(({ icon: Icon, title, body }) => (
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
                  Company status, stated plainly
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Zaino AI is currently run by its founder as an individual,
                before incorporation. The Tunisian company is being formed and
                is not yet registered: there is no registre de commerce number
                or matricule fiscal for Zaino AI at this time. When the
                company is registered, this page and the{" "}
                <Link
                  href="/legal"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Legal Notice
                </Link>{" "}
                will be updated with the registered name, address, RC number
                and matricule fiscal.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                If you need written confirmation of this status for a
                procurement or grant process, write to us and we will provide
                it.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button nativeButton={false} render={<Link href="/pricing" />}>
                  See plans
                </Button>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/legal" />}
                >
                  Read the Legal Notice
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
                <Mail className="size-4 text-muted-foreground" aria-hidden />
                Contact
              </h2>
              <ul className="mt-4 grid gap-3 text-sm text-muted-foreground">
                <li>
                  Email:{" "}
                  <a
                    href="mailto:team@zaino-ai.com"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    team@zaino-ai.com
                  </a>
                </li>
                <li>
                  WhatsApp:{" "}
                  <a
                    href={whatsappLink()}
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    {WHATSAPP_DISPLAY}
                  </a>
                </li>
                <li>
                  Support and billing questions:{" "}
                  <Link
                    href="/contact"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    contact page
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
