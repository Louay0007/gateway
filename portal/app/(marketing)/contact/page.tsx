import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { WhatsAppIcon } from "@/assets/icons/whatsapp";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { Button } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("contact.meta.title"),
    description: t("contact.meta.description"),
    alternates: { canonical: "/contact" },
  };
}

/**
 * /contact — the honest version of "contact sales".
 *
 * We do not have a sales team, so this page must not pretend to. It names
 * the three channels that actually reach a human and states the
 * expectation for each. A form that emails a black hole is the most common
 * way a small company wastes a warm lead's goodwill.
 *
 * No form on purpose: there is no ticketing system behind one, and a
 * `<form>` that silently drops a message is worse than a mailto.
 */
export default async function ContactPage() {
  const { t } = await getT();

  const channels = [
    {
      icon: Mail,
      label: t("contact.channel.email.label"),
      value: "team@zaino-ai.com",
      href: "mailto:team@zaino-ai.com",
      note: t("contact.channel.email.note"),
    },
    {
      icon: WhatsAppIcon,
      label: t("contact.channel.whatsapp.label"),
      value: WHATSAPP_DISPLAY,
      href: whatsappLink(),
      note: t("contact.channel.whatsapp.note"),
    },
    {
      icon: Phone,
      label: t("contact.channel.phone.label"),
      value: WHATSAPP_DISPLAY,
      href: `tel:+${WHATSAPP_NUMBER}`,
      note: t("contact.channel.phone.note"),
    },
  ];

  return (
    <>
      <SiteNav active="Contact" />
      <main className="pt-16">
        <section className="bg-background py-16 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 lg:px-8">
            <p className="text-sm font-medium text-muted-foreground">
              {t("contact.eyebrow")}
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              {t("contact.title")}
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
              {t("contact.lede")}
            </p>

            <ul className="mt-12 grid gap-4">
              {channels.map(({ icon: Icon, label, value, href, note }) => (
                <li
                  key={label}
                  className="flex flex-col gap-3 rounded-2xl border border-border p-6 sm:flex-row sm:items-start sm:gap-5"
                >
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Icon className="size-4 text-foreground" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
                      {label}
                    </p>
                    <a
                      href={href}
                      className="mt-1 block font-mono text-base break-all font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {value}
                    </a>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {note}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-12 rounded-2xl border border-border p-6">
              <p className="text-sm font-medium text-foreground">
                {t("contact.before.title")}
              </p>
              <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-muted-foreground">
                <li>
                  <strong className="font-medium text-foreground">
                    {t("contact.before.payment.strong")}
                  </strong>
                  {t("contact.before.payment.body")}
                </li>
                <li>
                  <strong className="font-medium text-foreground">
                    {t("contact.before.keys.strong")}
                  </strong>
                  {t("contact.before.keys.body1")}
                  <Link href="/dashboard/usage" className="underline underline-offset-4">
                    {t("contact.before.keys.usagePage")}
                  </Link>
                  {t("contact.before.keys.body2")}
                </li>
              </ul>
            </div>

            <div className="mt-10 flex flex-wrap gap-3">
              <Button size="lg" nativeButton={false} render={<Link href="/pricing" />}>
                {t("contact.seePlans")}
              </Button>
              <Button
                size="lg"
                variant="outline"
                nativeButton={false}
                render={<Link href="/connect" />}
              >
                {t("contact.connectTool")}
              </Button>
            </div>
          </div>
        </section>
      </main>
      <ZainoFooter />
    </>
  );
}
