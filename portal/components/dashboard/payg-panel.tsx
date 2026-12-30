"use client";

import { PAYG_PACKS } from "@/lib/payg/policy";
import { whatsappPaygLink } from "@/lib/whatsapp";
import { useLocale, useT } from "@/lib/i18n/client";
import { Panel } from "@/components/dashboard/panel";
import { WhatsAppIcon } from "@/assets/icons/whatsapp";
import { Button } from "@/components/ui/button";

/**
 * Pay-as-you-go packs — shown when a paid month is running.
 *
 * The customer taps a pack; WhatsApp opens with the pack, its prompt count
 * and its price already written. Staff confirm the payment and grant it
 * from the console; the wall adds the prompts until the period ends.
 * Packs cost more per prompt than the subscription, so the subscription
 * stays the better deal for a full month.
 */
export function PaygPanel({
  topups,
}: {
  topups: { id: string; prompts: number; priceTndMillimes: number; expiresAt: string }[];
}) {
  const t = useT();
  const locale = useLocale();
  const active = topups.filter((x) => new Date(x.expiresAt).getTime() > Date.now());
  const activePrompts = active.reduce((n, x) => n + x.prompts, 0);

  return (
    <Panel
      header={t("dash.payg.title")}
      description={t("dash.payg.lede")}
    >
      {active.length > 0 ? (
        <p className="mb-4 text-sm text-muted-foreground">
          {t("dash.payg.active")}:{" "}
          {t("dash.payg.activeBody", {
            prompts: activePrompts.toLocaleString(locale === "fr" ? "fr-FR" : "en-US"),
            count: String(active.length),
            date: new Date(active[0]!.expiresAt).toLocaleDateString(
              locale === "fr" ? "fr-FR" : "en-US",
              { month: "long", day: "numeric", timeZone: "UTC" },
            ),
          })}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PAYG_PACKS.map((pack) => (
          <div
            key={pack.id}
            className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4"
          >
            <p className="font-medium tabular-nums">
              {t("dash.payg.pack", {
                prompts: pack.prompts.toLocaleString(locale === "fr" ? "fr-FR" : "en-US"),
              })}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {t("dash.payg.perPrompt", {
                rate: (pack.priceTndMillimes / pack.prompts / 1000).toFixed(3),
              })}
            </p>
            <p className="text-sm font-medium tabular-nums">
              {(pack.priceTndMillimes / 1000).toLocaleString(locale === "fr" ? "fr-FR" : "en-US")} DT
            </p>
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={
                <a
                  href={whatsappPaygLink(pack)}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <WhatsAppIcon className="size-4" />
              {t("dash.payg.buy")}
            </Button>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t("dash.payg.note")}</p>
    </Panel>
  );
}
