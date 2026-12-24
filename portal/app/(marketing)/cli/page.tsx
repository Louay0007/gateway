import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Terminal } from "lucide-react";

import SiteNav from "@/components/marketing/site-nav";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { CommandChip } from "@/components/marketing/cli/command-chip";
import { CliMotion } from "@/components/marketing/cli/cli-motion";
import { HeroTerminal } from "@/components/marketing/cli/hero-terminal";
import { RunModeSwitcher } from "@/components/marketing/cli/run-mode-switcher";
import { SectionRail } from "@/components/marketing/cli/section-rail";
import { FlagTable } from "@/components/marketing/cli/flag-table";
import {
  CLI_FACTS,
  CONNECTOR_COMMANDS,
  SLASH_COMMANDS,
  TOOLS,
  cliContentFor,
} from "@/lib/content/cli";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("cli.meta.title"),
    description: t("cli.meta.description"),
    alternates: {
      canonical: "/cli",
    },
    openGraph: {
      title: t("cli.meta.ogTitle"),
      description: t("cli.meta.ogDescription"),
      url: "/cli",
    },
  };
}

/**
 * /cli — the surface for the terminal agent.
 *
 * WHY A PAGE AND NOT A SECTION. The download page has to serve two products in
 * one screen and ends up answering neither: a reader who arrived for the CLI
 * scrolls past an extension panel, and a reader who wants the extension meets
 * thirteen flags first. This page is the CLI's own surface, and the download
 * page stays the place you choose between the two clients.
 *
 * IT ALSO ANSWERS AT cli.zaino-ai.com. Caddy maps that host onto this route, so
 * every link here is written root-relative and works on both.
 *
 * THE DIRECTION IS DARK, ON PURPOSE. `.mkt-on-dark` pins the dark palette for
 * this subtree whatever the document theme is, the same way the footer does.
 * A terminal product documented on a white page reads as a brochure about
 * someone else's tool; the near-black canvas puts the reader in the shell they
 * are about to open. Violet stays reserved for actions and links — nothing
 * decorative is tinted — and the body type is the site's own scale, so this
 * page still belongs to the site.
 *
 * THE PAGE IS SERVER-RENDERED AND THE MOTION IS ONE CLIENT LAYER. Every
 * heading, flag and command is in the HTML — an answer engine quoting the flag
 * list is the point of the page. Four interactive pieces are client islands
 * (the typed terminal, the mode switcher, the sticky rail, the flag filter);
 * everything else is static and animated by a single GSAP pass that keys off
 * `data-cli-*` attributes. With JavaScript off the page is a complete
 * reference document, which is the correct failure mode.
 *
 * EVERY FACT ON IT COMES FROM THE SHIPPING BINARY. `zaino --help`, the
 * subcommand tree, the packaged README and the runtime tool list. The live
 * download page carried three claims that had drifted (a version three minors
 * behind, a package that 404s, and a CI variable the CLI does not read); this
 * page is the correction, so nothing here is copied from that page.
 */
export default async function CliPage() {
  const { t, locale } = await getT();
  const { USE_CASES, COMMANDS } = cliContentFor(locale);
  return (
    <div className="mkt-on-dark min-h-screen bg-[var(--mkt-bg)] text-[var(--mkt-ink)]">
      <SiteNav active="CLI" />
      <CliMotion />

      <main>
        {/* ── Hero ───────────────────────────────────────────────────────
            Left: what it is, and the install line above the fold. Right: the
            terminal that types the first run. The headline ships as real text
            split into words, each in its own overflow-hidden box, so the GSAP
            rise is a transform on words that are already in the document —
            no text is swapped in by script, and a crawler sees the sentence. */}
        <section className="relative overflow-hidden px-4 pt-32 pb-10 sm:px-6 lg:px-8 lg:pt-40">
          <div
            aria-hidden
            data-cli-drift
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] opacity-60"
            style={{
              background:
                "radial-gradient(ellipse 58% 52% at 16% 0%, var(--mkt-glow-1), transparent 70%), radial-gradient(ellipse 52% 48% at 84% 6%, var(--mkt-glow-2), transparent 72%)",
            }}
          />
          {/* A faint grid, masked to the centre: the pattern says "engineering
              surface" without a gradient wash behind every band. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] opacity-[0.18]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgb(255 255 255 / 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.06) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
              maskImage:
                "radial-gradient(ellipse 70% 60% at 50% 20%, black, transparent 75%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 70% 60% at 50% 20%, black, transparent 75%)",
            }}
          />

          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)] lg:gap-14">
            <div>
              <span
                data-cli-hero-fade
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 font-mono text-[11px] tracking-[0.04em] text-white/60"
              >
                <Terminal className="size-3" aria-hidden />
                v{CLI_FACTS.version} · {CLI_FACTS.package}
              </span>

              <h1 className="mt-6 text-4xl font-semibold leading-[1.04] tracking-[-0.035em] sm:text-5xl lg:text-[3.4rem]">
                <HeroLine words={t("cli.hero.headline1").split(" ")} />
                <HeroLine words={t("cli.hero.headline2").split(" ")} />
                <HeroLine words={t("cli.hero.headline3").split(" ")} />
              </h1>

              <p
                data-cli-hero-fade
                className="mt-5 max-w-[56ch] text-base leading-relaxed text-[var(--mkt-body)]"
              >
                {t("cli.hero.lede")}
              </p>

              <div data-cli-hero-fade className="mt-8 max-w-xl">
                <CommandChip command={CLI_FACTS.install} className="py-2.5" />
              </div>

              <dl
                data-cli-hero-fade
                className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]"
              >
                <div className="flex items-center gap-1.5">
                  <dt className="text-white/35">{t("cli.hero.runtime")}</dt>
                  <dd className="text-[var(--mkt-muted)]">{t("cli.hero.runtimeValue")}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <dt className="text-white/35">{t("cli.hero.platforms")}</dt>
                  <dd className="text-[var(--mkt-muted)]">{t("cli.hero.platformsValue")}</dd>
                </div>
              </dl>

              <div data-cli-hero-fade className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#install"
                  className="group inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--mkt-fill-1)] px-5 text-sm font-medium text-white transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
                >
                  {t("cli.hero.installCta")}
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </a>
                <Link
                  href="/download"
                  className="inline-flex h-11 items-center rounded-xl border border-white/15 px-5 text-sm font-medium text-white transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
                >
                  {t("cli.hero.vsCodeCta")}
                </Link>
              </div>
            </div>

            <div className="relative lg:mt-0">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 -top-6 bottom-0 -z-10 rounded-3xl opacity-70"
                style={{
                  background:
                    "radial-gradient(ellipse 70% 60% at 50% 0%, var(--mkt-glow-2), transparent 72%)",
                }}
              />
              <HeroTerminal />
            </div>
          </div>
        </section>

        {/* The sticky rail. It begins flush under the hero and pins once the
            hero has scrolled past, so the section index is always one click
            away on a page this long. */}
        <SectionRail />

        {/* ── Install ───────────────────────────────────────────────── */}
        <Section
          id="install"
          title={t("cli.install.title")}
          lede={t("cli.install.lede")}
        >
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
            <ol
              data-cli-reveal
              className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-7"
            >
              <Step n={1} title={t("cli.install.step1.title")}>
                <p className="text-[13.5px] leading-relaxed text-[var(--mkt-body)]">
                  {t("cli.install.step1.body1")} <Code>zaino</Code> {t("cli.install.step1.body2")} <Code>{CLI_FACTS.oneOff}</Code>.
                </p>
                <CommandChip command={CLI_FACTS.install} className="mt-3" />
              </Step>

              <Step n={2} title={t("cli.install.step2.title")}>
                <p className="text-[13.5px] leading-relaxed text-[var(--mkt-body)]">
                  {t("cli.install.step2.body1")} <Code>zn-</Code> {t("cli.install.step2.body2")}{" "}
                  <Code>{CLI_FACTS.configDir}</Code>{t("cli.install.step2.body3")}
                </p>
                <CommandChip command={CLI_FACTS.signIn} className="mt-3" />
              </Step>

              <Step n={3} title={t("cli.install.step3.title")}>
                <p className="text-[13.5px] leading-relaxed text-[var(--mkt-body)]">
                  {t("cli.install.step3.body1")}{" "}
                  <Code>ready</Code>{t("cli.install.step3.body2")}
                </p>
                <CommandChip command={CLI_FACTS.smoke} className="mt-3" />
              </Step>
            </ol>

            <aside
              data-cli-reveal
              className="self-start rounded-2xl border border-white/10 bg-white/[0.03] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.install.keepsTitle")}
              </h3>
              <dl className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-[13px]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <dt className="text-[var(--mkt-muted)]">{t("cli.install.config")}</dt>
                  <dd className="font-mono text-white/80">{CLI_FACTS.configDir}</dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <dt className="text-[var(--mkt-muted)]">{t("cli.install.sessions")}</dt>
                  <dd className="font-mono text-white/80">{CLI_FACTS.dataDir}</dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <dt className="text-[var(--mkt-muted)]">{t("cli.install.worktrees")}</dt>
                  <dd className="font-mono text-white/80">{CLI_FACTS.worktreeDir}</dd>
                </div>
              </dl>

              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="flex items-start gap-2 text-[13px] leading-relaxed text-[var(--mkt-muted)]">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-white/30" aria-hidden />
                  <span>
                    {t("cli.install.allowScripts1")} <Code>allowScripts</Code> {t("cli.install.allowScripts2")}
                  </span>
                </p>
                <CommandChip
                  command={`npm config set allow-scripts=${CLI_FACTS.package} --location=user`}
                  className="mt-3"
                />
              </div>

              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="text-[13px] leading-relaxed text-[var(--mkt-muted)]">
                  {t("cli.install.noBrowser")}
                </p>
                <CommandChip command="export ZAINO_API_KEY=zn-..." className="mt-3" />
              </div>
            </aside>
          </div>
        </Section>

        {/* ── Run modes ─────────────────────────────────────────────── */}
        <Section
          id="modes"
          title={t("cli.modes.title")}
          lede={t("cli.modes.lede")}
        >
          <div data-cli-reveal>
            <RunModeSwitcher />
          </div>
        </Section>

        {/* ── Use cases ─────────────────────────────────────────────── */}
        <Section
          id="use-cases"
          title={t("cli.useCases.title")}
          lede={t("cli.useCases.lede")}
        >
          <div
            data-cli-reveal
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2"
          >
            {USE_CASES.map((useCase) => (
              <article
                key={useCase.title}
                data-cli-reveal-item
                className="group flex min-w-0 flex-col rounded-xl border border-white/10 bg-white/[0.025] p-5 transition-colors duration-200 hover:border-white/20"
              >
                <h3 className="text-sm font-semibold text-white">
                  {useCase.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
                  {useCase.body}
                </p>
                <CommandChip
                  command={useCase.command}
                  className="mt-4"
                  tone="dark"
                />
              </article>
            ))}
          </div>
        </Section>

        {/* ── Approval ──────────────────────────────────────────────── */}
        <Section
          id="approval"
          title={t("cli.approval.title")}
          lede={t("cli.approval.lede")}
        >
          <div
            data-cli-reveal
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3"
          >
            <ApprovalCard
              label={t("cli.approval.default.label")}
              title={t("cli.approval.default.title")}
              body={
                <>
                  {t("cli.approval.default.body1")}<Code>zaino "…"</Code>{t("cli.approval.default.body2")}
                </>
              }
            />
            <ApprovalCard
              label={t("cli.approval.act.label")}
              title={t("cli.approval.act.title")}
              body={
                <>
                  <Code>--auto-approve false</Code> {t("cli.approval.act.body")}
                </>
              }
              extra={
                <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-black/45 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-white/75">
                  <code>{`Approve tool "editor" with input <preview>? [y/N]`}</code>
                </pre>
              }
              foot={
                <>
                  <Code>y</Code> {t("cli.approval.act.foot1")} <Code>yes</Code> {t("cli.approval.act.foot2")}
                </>
              }
            />
            <ApprovalCard
              label={t("cli.approval.headless.label")}
              title={t("cli.approval.headless.title")}
              body={
                <>
                  {t("cli.approval.headless.body1")}{" "}
                  <strong className="font-semibold text-white">{t("cli.approval.headless.strong")}</strong>{t("cli.approval.headless.body2")} <Code>--yolo</Code> {t("cli.approval.headless.body3")}
                </>
              }
            />
          </div>

          {/* The tool surface is the honest answer to "what does a yes cover",
              so it is marked as a caution rather than dressed as a feature.
              The colour is the `--warning` token, not a palette amber: the
              design gate refuses palette-level status colour outside
              globals.css, and a second amber would drift from the one the
              product already uses for the same meaning. */}
          <div
            data-cli-reveal
            className="mt-4 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning)]/[0.06] p-5"
          >
            <h3 className="text-sm font-semibold text-[var(--warning)]">
              {t("cli.approval.tools.title")}
            </h3>
            <p className="mt-2 max-w-[70ch] text-[13px] leading-relaxed text-white/70">
              {t("cli.approval.tools.body")}
            </p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {TOOLS.map((tool) => (
                <li
                  key={tool}
                  data-cli-reveal-item
                  className="rounded border border-[var(--warning)]/25 px-2 py-0.5 font-mono text-[11.5px] text-[var(--warning)]"
                >
                  {tool}
                </li>
              ))}
            </ul>
          </div>
        </Section>

        {/* ── Flags ─────────────────────────────────────────────────── */}
        <Section
          id="flags"
          title={t("cli.flags.title")}
          lede={t("cli.flags.lede")}
        >
          <FlagTable />
        </Section>

        {/* ── Commands ──────────────────────────────────────────────── */}
        <Section
          id="commands"
          title={t("cli.commands.title")}
          lede={t("cli.commands.lede")}
        >
          <dl
            data-cli-reveal
            className="overflow-hidden rounded-xl border border-white/10"
          >
            {COMMANDS.map((row) => (
              <div
                key={row.command}
                data-cli-reveal-item
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 border-b border-white/[0.07] px-4 py-3 transition-colors duration-150 last:border-0 hover:bg-white/[0.02] sm:grid-cols-[minmax(0,15rem)_1fr] sm:gap-5"
              >
                <dt className="min-w-0">
                  <code className="block break-words font-mono text-[12.5px] text-white/90">
                    zaino {row.command}
                  </code>
                </dt>
                <dd className="text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                  {row.meaning}
                </dd>
              </div>
            ))}
          </dl>

          <div
            data-cli-reveal
            className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2"
          >
            <div
              data-cli-reveal-item
              className="rounded-xl border border-white/10 bg-white/[0.025] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.commands.sessionTitle")}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
                {t("cli.commands.sessionBody")}
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {SLASH_COMMANDS.map((cmd) => (
                  <li
                    key={cmd}
                    className="rounded border border-white/12 px-2 py-0.5 font-mono text-[11.5px] text-white/80"
                  >
                    {cmd}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                <Code>/undo</Code> {t("cli.commands.sessionNote1")}{" "}
                <Code>/fork</Code> {t("cli.commands.sessionNote2")}{" "}
                <Code>/team</Code> {t("cli.commands.sessionNote3")}
              </p>
            </div>

            <div
              data-cli-reveal-item
              className="rounded-xl border border-white/10 bg-white/[0.025] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.commands.dashboardTitle")}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
                {t("cli.commands.dashboardBody")}
              </p>
              <CommandChip
                command={`zaino hub dashboard --port ${CLI_FACTS.dashboardPort}`}
                className="mt-3"
              />
            </div>
          </div>
        </Section>

        {/* ── Schedules ─────────────────────────────────────────────── */}
        <Section
          id="schedules"
          title={t("cli.schedules.title")}
          lede={t("cli.schedules.lede")}
        >
          <div
            data-cli-reveal
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-10"
          >
            <CodePanel
              file="terminal"
              code={`zaino schedule create "Daily code review" \\
  --cron "0 9 * * MON-FRI" \\
  --prompt "Review PRs opened yesterday and summarize issues." \\
  --workspace /path/to/repo \\
  --timeout 3600 \\
  --tags automation,review`}
            />

            <div data-cli-reveal-item className="self-start">
              <h3 className="text-sm font-semibold text-white">
                {t("cli.schedules.managing")}
              </h3>
              <dl className="mt-3 divide-y divide-white/[0.07] border-y border-white/[0.07]">
                {[
                  { cmd: 'zaino schedule list', what: t('cli.schedules.list') },
                  { cmd: 'zaino schedule trigger <id>', what: t('cli.schedules.trigger') },
                  { cmd: 'zaino schedule history <id>', what: t('cli.schedules.history') },
                  { cmd: 'zaino schedule export <id>', what: t('cli.schedules.export') },
                  { cmd: 'zaino schedule import <file>', what: t('cli.schedules.import') },
                ].map((row) => (
                  <div key={row.cmd} className="py-2.5">
                    <dt className="break-words font-mono text-[12px] text-white/90">
                      {row.cmd}
                    </dt>
                    <dd className="mt-1 text-[12.5px] text-[var(--mkt-muted)]">
                      {row.what}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                {t("cli.schedules.delivery1")}{" "}
                <Code>--delivery-adapter</Code> {t("cli.schedules.delivery2")} <Code>--delivery-thread</Code>.
              </p>
            </div>
          </div>
        </Section>

        {/* ── Connectors ────────────────────────────────────────────── */}
        <Section
          id="connectors"
          title={t("cli.connectors.title")}
          lede={t("cli.connectors.lede")}
        >
          <div
            data-cli-reveal
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-10"
          >
            <div className="relative">
              {/* The trace: a violet hairline that draws itself down the list
                  and connects the channel rows. It is the one graphic on the
                  page that is drawn rather than laid out, and it earns its
                  place by showing that all five feed one session. */}
              <span
                aria-hidden
                data-cli-trace
                className="absolute top-4 bottom-4 left-[3px] w-px bg-gradient-to-b from-white/10 via-[var(--mkt-accent)]/40 to-white/10"
              />
              <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                {[
                  { name: 'Telegram', form: 'zaino connect telegram -k <bot-token>', mode: 'Polling' },
                  { name: 'Slack', form: 'zaino connect slack --bot-token $TOKEN', mode: 'Socket' },
                  { name: 'Google Chat', form: 'zaino connect gchat --base-url https://your-domain.com', mode: 'Webhook' },
                  { name: 'WhatsApp', form: 'zaino connect whatsapp --base-url https://your-domain.com', mode: 'Webhook' },
                  { name: 'Linear', form: 'zaino connect linear --api-key $KEY', mode: 'Webhook' },
                ].map((channel) => (
                  <li
                    key={channel.name}
                    data-cli-reveal-item
                    className="relative min-w-0 rounded-lg border border-white/10 bg-white/[0.025] py-2.5 pl-5 pr-3 transition-colors duration-200 hover:border-white/20 hover:bg-white/[0.04]"
                  >
                    <span
                      aria-hidden
                      className="absolute top-1/2 left-[3px] size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-[var(--mkt-bg)]"
                    >
                      <span className="absolute inset-[2px] rounded-full bg-[var(--mkt-accent)]/70" />
                    </span>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <p className="text-[13px] font-medium text-white">
                        {channel.name}
                      </p>
                      <span className="font-mono text-[10.5px] tracking-[0.04em] text-white/30 uppercase">
                        {channel.mode}
                      </span>
                    </div>
                    <code className="mt-1 block break-words font-mono text-[11.5px] text-white/60">
                      {channel.form}
                    </code>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                <Code>zaino connect --stop</Code> {t("cli.connectors.stop1")}
              </p>
            </div>

            <div
              data-cli-reveal-item
              className="self-start rounded-xl border border-white/10 bg-white/[0.025] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.connectors.chatTitle")}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
                {t("cli.connectors.chatBody")}
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {CONNECTOR_COMMANDS.map((cmd) => (
                  <li
                    key={cmd}
                    className="rounded border border-white/12 px-2 py-0.5 font-mono text-[11.5px] text-white/80"
                  >
                    {cmd}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                <Code>/yolo</Code> {t("cli.connectors.chatNote1")}{" "}
                <Code>/cwd</Code> {t("cli.connectors.chatNote2")}
              </p>
            </div>
          </div>
        </Section>

        {/* ── CI ────────────────────────────────────────────────────── */}
        <Section
          id="headless"
          title={t("cli.headless.title")}
          lede={t("cli.headless.lede")}
        >
          <div
            data-cli-reveal
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-10"
          >
            <div className="self-start" data-cli-reveal-item>
              <CodePanel
                file="ci.sh"
                code={`# in the runner's environment
export ZAINO_API_KEY=zn-...

# a diff in, a review out
git diff origin/main | zaino --json "review these changes" | jq .

# fix the build, bounded: halt after 5 consecutive mistakes
zaino --yolo --retries 5 "run the tests and fix any failures"`}
              />
              <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                <Code>--verbose</Code> {t("cli.headless.verbose1")}
              </p>
            </div>

            <div
              data-cli-reveal-item
              className="self-start rounded-xl border border-white/10 bg-white/[0.025] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.headless.envTitle")}
              </h3>
              <dl className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 text-[12.5px]">
                {[
                  ['ZAINO_API_KEY', t('cli.headless.env1')],
                  ['ZAINO_DATA_DIR', t('cli.headless.env2')],
                  ['ZAINO_LOG_LEVEL', t('cli.headless.env3')],
                  ['ZAINO_LOG_PATH', t('cli.headless.env4')],
                  ['ZAINO_SANDBOX', t('cli.headless.env5')],
                ].map(([name, what]) => (
                  <div key={name} className="flex flex-col gap-0.5">
                    <dt className="break-words font-mono text-[11.5px] text-white/85">
                      {name}
                    </dt>
                    <dd className="text-[var(--mkt-muted)]">{what}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 border-t border-white/10 pt-3 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                <Code>--key</Code> {t("cli.headless.keyNote1")}
              </p>
            </div>
          </div>
        </Section>

        {/* ── Troubleshooting ───────────────────────────────────────── */}
        <Section
          id="trouble"
          title={t("cli.trouble.title")}
          lede={t("cli.trouble.lede")}
        >
          <div
            data-cli-reveal
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3"
          >
            {[
              {
                cmd: 'zaino doctor',
                title: t('cli.trouble.doctor.title'),
                body: t('cli.trouble.doctor.body'),
              },
              {
                cmd: 'zaino doctor fix',
                title: t('cli.trouble.fix.title'),
                body: t('cli.trouble.fix.body'),
              },
              {
                cmd: 'zaino doctor log',
                title: t('cli.trouble.log.title'),
                body: t('cli.trouble.log.body'),
              },
            ].map((item) => (
              <div
                key={item.cmd}
                data-cli-reveal-item
                className="rounded-xl border border-white/10 bg-white/[0.025] p-4 transition-colors duration-200 hover:border-white/20"
              >
                <h3 className="text-[13.5px] font-semibold text-white">
                  {item.title}
                </h3>
                <code className="mt-2 block break-words font-mono text-[11.5px] text-white/70">
                  {item.cmd}
                </code>
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-[var(--mkt-muted)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          <div
            data-cli-reveal
            className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2"
          >
            <div
              data-cli-reveal-item
              className="rounded-xl border border-white/10 bg-white/[0.025] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.trouble.certTitle")}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
                {t("cli.trouble.certBody1")} <Code>ZAINO_DEBUG=1</Code> {t("cli.trouble.certBody2")}
              </p>
            </div>
            <div
              data-cli-reveal-item
              className="rounded-xl border border-white/10 bg-white/[0.025] p-5"
            >
              <h3 className="text-sm font-semibold text-white">
                {t("cli.trouble.updateTitle")}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
                <Code>zaino update</Code> {t("cli.trouble.updateBody1")}
              </p>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--mkt-muted)]">
                {t("cli.trouble.version1", { version: CLI_FACTS.version })}{" "}
                <Code>zaino --version</Code> {t("cli.trouble.version2")}
              </p>
            </div>
          </div>
        </Section>

        {/* ── Close ─────────────────────────────────────────────────── */}
        <section className="border-t border-white/10 px-4 py-16 sm:px-6 lg:px-8">
          <div
            data-cli-reveal
            className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 md:flex-row md:items-center"
          >
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-white">
                {t("cli.close.title")}
              </h2>
              <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-[var(--mkt-body)]">
                {t("cli.close.body")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/pricing"
                className="group inline-flex h-11 items-center gap-2 overflow-hidden rounded-xl bg-[var(--mkt-fill-1)] px-5 text-sm font-medium text-white transition-transform duration-200 hover:-translate-y-0.5"
              >
                {t("cli.close.plans")}
                <ArrowRight
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <Link
                href="/docs"
                className="inline-flex h-11 items-center rounded-xl border border-white/15 px-5 text-sm font-medium text-white transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.04]"
              >
                {t("cli.close.docs")}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <ZainoFooter />
    </div>
  );
}

/* ── Local primitives ─────────────────────────────────────────────── */

/** One line of the headline: words in clipped boxes, so a transform can raise
 *  them out of the line without leaving a gap in the layout. */
function HeroLine({ words }: { words: string[] }) {
  return (
    <span className="block overflow-hidden pb-[0.06em]" data-cli-hero-line>
      {words.map((word, i) => (
        <span
          key={`${word}-${i}`}
          data-cli-hero-word
          className="inline-block will-change-transform"
        >
          {word}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}

/** A page section: a heading, a lede at the reading measure, then content. */
function Section({
  id,
  title,
  lede,
  children,
}: {
  id: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-28 border-t border-white/10 px-4 py-14 sm:px-6 lg:px-8 lg:py-20"
    >
      <div className="mx-auto w-full max-w-6xl">
        <div className="max-w-[64ch]" data-cli-reveal>
          <h2
            id={`${id}-heading`}
            data-cli-reveal-item
            className="text-balance text-2xl font-semibold tracking-[-0.025em] text-white outline-none sm:text-[1.75rem]"
          >
            {title}
          </h2>
          <p
            data-cli-reveal-item
            className="mt-3 text-[14.5px] leading-relaxed text-[var(--mkt-body)]"
          >
            {lede}
          </p>
        </div>
        <div className="mt-8 min-w-0">{children}</div>
      </div>
    </section>
  );
}

/** A numbered install step: the number, the title, the body, the command. */
function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li data-cli-reveal-item className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-4">
      <span className="mt-0.5 flex size-7 items-center justify-center rounded-full border border-white/15 font-mono text-[12px] tabular-nums text-white/60">
        {n}
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <div className="mt-1.5">{children}</div>
      </div>
    </li>
  );
}

/** One of the three approval postures, in the same shape. */
function ApprovalCard({
  label,
  title,
  body,
  extra,
  foot,
}: {
  label: string;
  title: string;
  body: ReactNode;
  extra?: ReactNode;
  foot?: ReactNode;
}) {
  return (
    <div
      data-cli-reveal-item
      className="flex flex-col rounded-xl border border-white/10 bg-white/[0.025] p-5 transition-colors duration-200 hover:border-white/20"
    >
      <span className="font-mono text-[10.5px] tracking-[0.08em] text-white/30 uppercase">
        {label}
      </span>
      <h3 className="mt-1 text-sm font-semibold text-white">{title}</h3>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--mkt-body)]">
        {body}
      </p>
      {extra}
      {foot ? (
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--mkt-muted)]">
          {foot}
        </p>
      ) : null}
    </div>
  );
}

/** A labelled code panel. The caption names what the snippet is, which is the
 *  one question a reader has when copying it. */
function CodePanel({ file, code }: { file: string; code: string }) {
  return (
    <figure data-ui className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-black/45">
      <figcaption className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
        <span className="font-mono text-[11px] text-white/45">{file}</span>
        <span className="font-mono text-[10px] text-white/25">shell</span>
      </figcaption>
      <pre className="min-w-0 overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-white/80">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

/** Inline code on the dark canvas, at the size the surrounding copy runs. */
function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.92em] text-white/90">
      {children}
    </code>
  );
}
