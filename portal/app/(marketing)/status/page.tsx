import type { Metadata } from "next";
import Link from "next/link";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { overall, probeAll, type ComponentState } from "@/lib/status/probe";
import { getT } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("status.meta.title"),
    description: t("status.meta.description"),
    alternates: { canonical: "/status" },
  };
}

/**
 * /status — probed over the public path and cached for 30 s.
 *
 * Competitors host a status page off-site with 90-day history. That is the
 * right end state and it needs Prometheus running (see
 * `docker-compose.monitoring.yml`). This page is the honest first step: it
 * probes the real public endpoints and says so, rather than displaying a green
 * dot somebody last updated by hand.
 *
 * `force-dynamic` is load-bearing — a prerendered status page is a lie. The
 * probe itself is cached for 30 s inside `probe.ts` so a reload does not spend
 * a second re-measuring.
 */
export const dynamic = "force-dynamic";

const TONE: Record<ComponentState, { tone: string; dot: string }> = {
  operational: { tone: "text-success", dot: "bg-success" },
  degraded: { tone: "text-warning", dot: "bg-warning" },
  down: { tone: "text-destructive", dot: "bg-destructive" },
  unknown: { tone: "text-muted-foreground", dot: "bg-muted-foreground" },
};

const STATE_KEY: Record<ComponentState, string> = {
  operational: "status.state.operational",
  degraded: "status.state.degraded",
  down: "status.state.down",
  unknown: "status.state.unknown",
};

export default async function StatusPage() {
  const components = await probeAll();
  const state = overall(components);
  const { t } = await getT();
  const headline = TONE[state];

  return (
    <>
      <SiteNav active="Status" />
      <main className="pt-16">
        <section className="border-b border-border bg-background py-14 sm:py-20">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
            <p className="text-sm font-medium text-muted-foreground">{t("status.eyebrow")}</p>
            <h1 className="mt-3 flex flex-wrap items-center gap-3 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              <span
                className={cn("inline-block size-3 rounded-full", headline.dot)}
                aria-hidden
              />
              {state === "operational" ? t("status.allOperational") : t(STATE_KEY[state])}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
              {t("status.lede")}
            </p>
          </div>
        </section>

        <section className="bg-background py-10 sm:py-14">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
            <ul className="grid gap-3">
              {components.map((c) => {
                const copy = TONE[c.state];
                const okCount = c.history.filter((h) => h.ok).length;
                return (
                  <li
                    key={c.id}
                    className="rounded-xl border border-border bg-card p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {t(`status.component.${c.id}.name`)}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                          {t(`status.component.${c.id}.what`)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {c.latencyMs != null ? `${c.latencyMs} ms` : "—"}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 text-xs font-medium",
                            copy.tone,
                          )}
                        >
                          <span className={cn("inline-block size-2 rounded-full", copy.dot)} aria-hidden />
                          {t(STATE_KEY[c.state])}
                        </span>
                      </div>
                    </div>

                    {/* Ten-check strip: a flat colour for each probe. Wide
                        enough to show a blip, small enough to read at a
                        glance. */}
                    <div
                      className="mt-3 flex gap-1"
                      role="img"
                      aria-label={t("status.checksAria", {
                        ok: String(okCount),
                        total: String(c.history.length),
                      })}
                    >
                      {c.history.map((h, i) => (
                        <span
                          key={i}
                          className={cn(
                            "h-1.5 flex-1 rounded-full",
                            h.ok ? "bg-success/70" : "bg-destructive/70",
                          )}
                        />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>

            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              {t("status.failure.prompt")}{" "}
              <Link href="/contact" className="font-medium text-foreground underline underline-offset-4">
                {t("status.failure.tellUs")}
              </Link>
              {t("status.failure.body")}
            </p>
          </div>
        </section>
      </main>
      <ZainoFooter />
    </>
  );
}
