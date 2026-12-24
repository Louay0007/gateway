import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Download, ShieldCheck } from 'lucide-react';

import SiteNav from '@/components/marketing/site-nav';
import ZainoFooter from '@/components/marketing/zaino-footer';
import { CodeBlock } from '@/components/docs/code-block';
import { CLI, EXTENSION_FILE, EXTENSION_VERSION } from '@/lib/content/clients';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t('download.meta.title'),
    description: t('download.meta.description'),
    alternates: { canonical: "/download" },
  };
}

/**
 * /download — the official clients, the CLI first.
 *
 * This page used to be a "not yet" page for a CLI, with Claude Desktop
 * instructions and curl diagnostics standing in for a shipped product. The
 * CLI is now the primary product: one npm package, one sign-in, and the same
 * agent the VS Code extension runs.
 *
 * THE macOS APP IS NOT LISTED, because no build exists. It had a section with
 * two .dmg buttons and a Gatekeeper workaround for installers nobody could
 * download; a download page that links a missing artifact is worse than one
 * that omits it. Bring the section back the same day the .dmg files ship.
 *
 * The layout is deliberately short. A visitor arriving here wants three
 * answers — is it ready, how do I install it, what happens next — and the
 * page gives them in that order, with the install above the fold.
 */

/** Minimum editor version. The .vsix path and version live in
 *  lib/content/clients so the landing page cannot print a different one. */
const VS_CODE_VERSION = '1.101 or newer';

/** The same directory /api/downloads lists, so both agree on what shipped. */
const DOWNLOADS_DIR = process.env.DOWNLOADS_DIR || '/app/data/downloads';

/**
 * The size printed beside the button, read from the artifact itself.
 *
 * Hardcoding "14 MB" was wrong within one build: the file is 14.6 MB, and a
 * hand-typed size drifts on every release. `stat` is the one source of truth
 * — the same bytes Caddy serves. Decimal units (1 MB = 1,000,000) because
 * that is what the visitor's file manager shows for the download they just
 * saved; binary MiB would print 13.9 MB for the same file and read as a
 * different one. When the file is absent (a dev checkout with no
 * DOWNLOADS_DIR) the size is simply not claimed, rather than printing a
 * number nobody verified.
 */
async function bytesOrZero(path: string): Promise<number> {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

/**
 * A size label, or null when the file is absent.
 *
 * Every path passed here is a literal `join(DOWNLOADS_DIR, '…')` at the call
 * site. That matters: a dynamic segment in the join makes Turbopack trace the
 * whole project into the standalone bundle, and the Docker image carries the
 * cost on every deploy.
 */
async function sizeLabel(path: string): Promise<string | null> {
  const size = await bytesOrZero(path);
  return size > 0 ? `${(size / 1_000_000).toFixed(1)} MB` : null;
}

const INSTALL_COMMAND = `code --install-extension ~/Downloads/zaino-1.0.2.vsix`;

const verifyCommand = `code --list-extensions | grep zaino`;

/**
 * The CLI install, in the order a new user hits it: install, trust the key,
 * prove it works. Each block is copy-pasteable and none of them require a
 * second package manager — the launcher runs on Node and the agent binary
 * embeds Bun, which is the question this section exists to answer.
 */
/** The commands a reader actually types, at the width a page can show. */
/** The four chat aliases. The alias IS the model id — never a vendor name. */
export default async function DownloadPage() {
  const { t } = await getT();
  const extensionPath = join(DOWNLOADS_DIR, 'zaino-1.0.2.vsix');
  const size = await sizeLabel(extensionPath);
  const cliSteps = [
    { title: t("download.cli.step1.title"), body: t("download.cli.step1.body", { binary: CLI.binary, node: CLI.node }), language: "bash", filename: "terminal", code: CLI.install },
    { title: t("download.cli.step2.title"), body: t("download.cli.step2.body"), language: "bash", filename: "terminal", code: CLI.signIn },
    { title: t("download.cli.step3.title"), body: t("download.cli.step3.body"), language: "bash", filename: "terminal", code: CLI.smoke },
  ];
  const cliCommands = [
    { command: "zaino", what: t("download.cli.cmd1") },
    { command: 'zaino "refactor this function"', what: t("download.cli.cmd2") },
    { command: 'zaino -p "plan the migration"', what: t("download.cli.cmd3") },
    { command: 'zaino --auto-approve false "fix the build"', what: t("download.cli.cmd4") },
    { command: 'zaino --json "find TODO comments"', what: t("download.cli.cmd5") },
    { command: 'zaino --worktree "try a rewrite"', what: t("download.cli.cmd6") },
    { command: "zaino --id <session-id>", what: t("download.cli.cmd7") },
    { command: "zaino history", what: t("download.cli.cmd8") },
  ];
  const cliRequirements = [
    { label: t("download.cli.req.runtime"), value: t("download.cli.req.runtimeValue", { node: CLI.node }) },
    { label: t("download.cli.req.package"), value: t("download.cli.req.packageValue", { package: CLI.package, version: CLI.version }) },
    { label: t("download.cli.req.platforms"), value: t("download.cli.req.platformsValue") },
    { label: t("download.cli.req.account"), value: t("download.cli.req.accountValue") },
  ];
  const tierRows = [
    { tier: "fast", use: t("download.tiers.fast"), price: "$1.00 in · $5.00 out" },
    { tier: "smart", use: t("download.tiers.smart"), price: "$3.00 in · $15.00 out" },
    { tier: "frontier", use: t("download.tiers.frontier"), price: "$15.00 in · $75.00 out" },
    { tier: "fable", use: t("download.tiers.fable"), price: "$15.00 in · $75.00 out" },
  ];
  const installSteps = [
    { title: t("download.ext.step1.title"), body: t("download.ext.step1.body") },
    { title: t("download.ext.step2.title"), body: t("download.ext.step2.body") },
    { title: t("download.ext.step3.title"), body: t("download.ext.step3.body") },
  ];
  const requirements = [
    { label: t("download.req.editor"), value: t("download.req.editorValue", { version: VS_CODE_VERSION }) },
    { label: t("download.req.platforms"), value: t("download.req.platformsValue") },
    { label: t("download.req.network"), value: t("download.req.networkValue") },
    { label: t("download.req.account"), value: t("download.req.accountValue") },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-mkt-bg text-mkt-ink">
      <SiteNav active="Download" />

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16 sm:py-20">
        {/* ── Header: the announcement, with the download in reach ─────── */}
        <header className="max-w-[62ch]">
          <span className="inline-flex items-center gap-2 rounded-full border border-mkt-line-strong px-3 py-1 text-[11px] font-medium tracking-[0.08em] text-mkt-muted uppercase">
            {/* The success token, not a raw palette colour: the design-system
                test refuses palette-level status colours outside globals.css,
                and this dot means exactly what "success" means. */}
            <span className="size-1.5 rounded-full bg-success" aria-hidden />
            {t("download.available")}
          </span>
          <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-mkt-ink sm:text-5xl">
            {t("download.title")}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-mkt-muted">
            {t("download.lede")}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#cli"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-mkt-ink px-5 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90"
            >
              <Download className="size-4" aria-hidden />
              {t("download.cta.installCli")}
            </a>
            <a
              href="#vs-code"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-mkt-line-strong px-5 text-sm font-medium text-mkt-ink transition-colors hover:bg-mkt-surface"
            >
              {t("download.cta.vsCode")}
            </a>
          </div>
        </header>

        {/* ── The CLI: the primary product, first on the page ───────────── */}
        <section id="cli" aria-labelledby="cli-heading" className="mt-16 scroll-mt-24">
          <h2
            id="cli-heading"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            {t("download.cli.heading")}
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            {t("download.cli.body1")}{' '}
            <code className="rounded bg-mkt-surface px-1.5 py-0.5 font-mono text-[12px] text-mkt-ink">
              {CLI.binary}
            </code>
            {t("download.cli.body2")}{' '}
            <code className="rounded bg-mkt-surface px-1.5 py-0.5 font-mono text-[12px] text-mkt-ink">
              {CLI.package}
            </code>
            {t("download.cli.body3")}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-mkt-line px-2.5 py-1 font-mono text-[11px] text-mkt-muted">
              npm install -g {CLI.package}
            </span>
            <span className="text-[13px] text-mkt-muted">
              {t("download.cli.meta", { version: CLI.version, node: CLI.node })}
            </span>
          </div>

          <ol className="mt-8 grid gap-7">
            {cliSteps.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[1.75rem_1fr] gap-4">
                <span className="mt-0.5 flex size-7 items-center justify-center rounded-full border border-mkt-line-strong text-xs font-semibold tabular-nums text-mkt-muted">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-mkt-ink">{step.title}</p>
                  <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
                    {step.body}
                  </p>
                  <CodeBlock
                    className="mt-3"
                    language={step.language}
                    filename={step.filename}
                    code={step.code}
                  />
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 rounded-xl border border-mkt-line bg-mkt-surface p-4">
            <div className="flex items-start gap-2 text-[13px] leading-relaxed text-mkt-muted">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {/* The allowScripts notice is the most common install scare, so it
                  is answered here rather than left to a support thread. */}
              <p>
                {t("download.cli.allowScripts1")} <code className="font-mono text-[12px] text-mkt-ink">allowScripts</code>{' '}
                {t("download.cli.allowScripts2")}{' '}
                <code className="font-mono text-[12px] text-mkt-ink">
                  npm config set allow-scripts={CLI.package} --location=user
                </code>
                .
              </p>
            </div>
          </div>

          <h3 className="mt-10 text-sm font-semibold tracking-tight text-mkt-ink">
            {t("download.cli.commandsHeading")}
          </h3>
          <dl className="mt-4 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {cliCommands.map((row) => (
              <div
                key={row.command}
                className="grid gap-1 border-b border-mkt-line px-4 py-3 last:border-0 sm:grid-cols-[minmax(0,20rem)_1fr] sm:gap-4"
              >
                <dt className="min-w-0">
                  <code className="block overflow-x-auto whitespace-nowrap font-mono text-[12px] text-mkt-ink">
                    {row.command}
                  </code>
                </dt>
                <dd className="text-[13px] leading-relaxed text-mkt-muted">
                  {row.what}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[12px] leading-relaxed text-mkt-muted">
            {t("download.cli.slash1")} <code className="font-mono">/model</code>,{' '}
            <code className="font-mono">/settings</code>, <code className="font-mono">/mcp</code>,{' '}
            <code className="font-mono">/compact</code>, <code className="font-mono">/fork</code>,{' '}
            <code className="font-mono">/undo</code>, <code className="font-mono">/history</code>.{' '}
            <code className="font-mono">zaino doctor</code> {t("download.cli.slash2")}{' '}
            <code className="font-mono">zaino update</code> {t("download.cli.slash3")}
          </p>

          <h3 className="mt-10 text-sm font-semibold tracking-tight text-mkt-ink">
            {t("download.cli.beforeHeading")}
          </h3>
          <dl className="mt-4 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {cliRequirements.map((row) => (
              <div
                key={row.label}
                className="grid gap-1 border-b border-mkt-line px-4 py-3 last:border-0 sm:grid-cols-[9rem_1fr] sm:gap-4"
              >
                <dt className="text-[10px] tracking-[0.1em] text-mkt-muted uppercase sm:pt-0.5">
                  {row.label}
                </dt>
                <dd className="text-[13px] leading-relaxed text-mkt-ink">{row.value}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-10 text-sm font-semibold tracking-tight text-mkt-ink">
            {t("download.cli.ciHeading")}
          </h3>
          <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            {t("download.cli.ciBody1")}{' '}
            <code className="rounded bg-mkt-surface px-1.5 py-0.5 font-mono text-[12px] text-mkt-ink">
              zaino auth
            </code>{' '}
            {t("download.cli.ciBody2")} <code className="font-mono text-[12px] text-mkt-ink">zn-</code>{t("download.cli.ciBody3")}
          </p>
          <CodeBlock
            className="mt-3"
            language="bash"
            filename="ci.sh"
            code={`${CLI.ciExport}\n${CLI.smoke}`}
          />
        </section>

        {/* ── The extension ─────────────────────────────────────────────── */}
        <section id="vs-code" aria-labelledby="install" className="mt-16 scroll-mt-24">
          <h2
            id="install"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            {t("download.ext.heading")}
          </h2>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a
              href={EXTENSION_FILE}
              download
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-mkt-ink px-4 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90"
            >
              <Download className="size-4" aria-hidden />
              {t("download.ext.download")}
            </a>
            <span className="text-[13px] text-mkt-muted">
              v{EXTENSION_VERSION}
              {size ? ` · ${size}` : ''}
            </span>
          </div>
          <ol className="mt-6 grid gap-6">
            {installSteps.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[1.75rem_1fr] gap-4">
                <span className="mt-0.5 flex size-7 items-center justify-center rounded-full border border-mkt-line-strong text-xs font-semibold tabular-nums text-mkt-muted">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-mkt-ink">{step.title}</p>
                  <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
                    {step.body}
                  </p>

                  {i === 1 ? (
                    <div className="mt-5 min-w-0">
                      <p className="text-[12px] text-mkt-muted">
                        {t("download.ext.terminalHint")}
                      </p>
                      <CodeBlock
                        className="mt-2.5"
                        language="bash"
                        filename="install.sh"
                        code={INSTALL_COMMAND}
                      />
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── What you get ─────────────────────────────────────────────── */}
        <section aria-labelledby="tiers" className="mt-16">
          <h2
            id="tiers"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            {t("download.tiers.heading")}
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            {t("download.tiers.body1")}<code className="font-mono text-[12px] text-mkt-ink">--model fast</code>{t("download.tiers.body2")}
          </p>
          <dl className="mt-6 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {tierRows.map((row) => (
              <div
                key={row.tier}
                className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-0.5 border-b border-mkt-line px-4 py-3 last:border-0 sm:grid-cols-[8rem_1fr_auto] sm:gap-x-4 sm:gap-y-0"
              >
                <dt className="col-start-1 row-start-1 font-mono text-[13px] font-semibold text-mkt-ink">
                  {row.tier}
                </dt>
                {/* One row on a phone (tier · price), three columns from sm up.
                    Left to stack, the price fell onto a third line and every
                    row read as a paragraph. */}
                <dd className="col-span-2 row-start-2 text-[13px] leading-relaxed text-mkt-muted sm:col-span-1 sm:col-start-2 sm:row-start-1">
                  {row.use}
                </dd>
                <dd className="col-start-2 row-start-1 text-right font-mono text-[12px] whitespace-nowrap text-mkt-muted tabular-nums sm:col-start-3">
                  {row.price}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[11px] text-mkt-muted">
            {t("download.tiers.note")}
          </p>
        </section>

        {/* ── Requirements ─────────────────────────────────────────────── */}
        <section aria-labelledby="requirements" className="mt-16">
          <h2
            id="requirements"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            {t("download.req.heading")}
          </h2>
          <dl className="mt-6 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {requirements.map((row) => (
              <div
                key={row.label}
                className="grid gap-1 border-b border-mkt-line px-4 py-3 last:border-0 sm:grid-cols-[9rem_1fr] sm:gap-4"
              >
                <dt className="text-[10px] tracking-[0.1em] text-mkt-muted uppercase sm:pt-0.5">
                  {row.label}
                </dt>
                <dd className="text-[13px] leading-relaxed text-mkt-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 flex items-start gap-2 text-[13px] leading-relaxed text-mkt-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t("download.req.unsigned")}
          </p>
        </section>

        {/* ── Verify ───────────────────────────────────────────────────── */}
        <section aria-labelledby="verify" className="mt-16">
          <h2
            id="verify"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            {t("download.verify.heading")}
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            {t("download.verify.body")}
          </p>
          <CodeBlock
            className="mt-4"
            language="bash"
            filename="verify.sh"
            code={verifyCommand}
          />
        </section>

        {/* ── Closing ──────────────────────────────────────────────────── */}
        <section className="mt-16 border-t border-mkt-line pt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-[46ch] text-sm leading-relaxed text-mkt-muted">
              {t("download.closing.body")}
            </p>
            <Link
              href="/sign-up"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-mkt-ink px-4 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90"
            >
              {t("download.closing.cta")}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <ZainoFooter />
    </div>
  );
}
