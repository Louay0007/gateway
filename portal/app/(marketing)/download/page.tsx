import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Download, ShieldCheck } from 'lucide-react';

import SiteNav from '@/components/marketing/site-nav';
import ZainoFooter from '@/components/marketing/zaino-footer';
import { CodeBlock } from '@/components/docs/code-block';
import { CLI, EXTENSION_FILE, EXTENSION_VERSION } from '@/lib/content/clients';

export const metadata: Metadata = {
  title: 'Download Zaino AI — CLI, desktop app and VS Code extension',
  description:
    'Install the Zaino AI CLI with npm, or download Zaino AI APP for macOS, or the official extension for VS Code. One key, one plan, the same agent in your terminal, your editor and a window.',
  alternates: { canonical: "/download" },
};

/**
 * /download — the official clients, the CLI first.
 *
 * This page used to be a "not yet" page for a CLI, with Claude Desktop
 * instructions and curl diagnostics standing in for a shipped product. The
 * CLI is now the primary product: one npm package, one sign-in, and the same
 * agent the desktop app and extension run.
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

/** The two macOS installers, named exactly as /api/downloads classifies them. */
const MAC_DOWNLOADS = [
  {
    label: 'Apple Silicon',
    detail: 'M1 and later',
    href: '/downloads/zaino-desktop-mac-arm64.dmg',
  },
  {
    label: 'Intel',
    detail: 'Macs before 2021',
    href: '/downloads/zaino-desktop-mac-x64.dmg',
  },
] as const;

const INSTALL_STEPS = [
  {
    title: 'Download the extension',
    body: 'A single .vsix file. No account is needed to download it.',
  },
  {
    title: 'Install it in VS Code',
    body: 'Open the Extensions view, choose “Install from VSIX…”, and pick the file you downloaded.',
  },
  {
    title: 'Sign in and start coding',
    body: 'Click “Sign in with Zaino AI”. Your browser opens the approval page, you confirm the code, and a key is created for you — no key to copy.',
  },
] as const;

const REQUIREMENTS = [
  { label: 'Editor', value: `VS Code ${VS_CODE_VERSION}` },
  { label: 'Platforms', value: 'macOS, Windows, Linux' },
  { label: 'Network', value: 'api.zaino-ai.com' },
  { label: 'Account', value: 'Any active Zaino plan (or the 3-day trial)' },
] as const;

const INSTALL_COMMAND = `code --install-extension ~/Downloads/zaino-1.0.1.vsix`;

const verifyCommand = `code --list-extensions | grep zaino`;

/**
 * The CLI install, in the order a new user hits it: install, trust the key,
 * prove it works. Each block is copy-pasteable and none of them require a
 * second package manager — the launcher runs on Node and the agent binary
 * embeds Bun, which is the question this section exists to answer.
 */
const CLI_STEPS = [
  {
    title: `Install from npm`,
    body: `One package, ${CLI.binary} on your PATH. Needs Node ${CLI.node} or newer — no Bun, no separate agent download.`,
    language: 'bash',
    filename: 'terminal',
    code: CLI.install,
  },
  {
    title: 'Sign in once',
    body: 'Prints a short code. Approve it in the browser and the CLI stores the key it minted for you — there is nothing to paste.',
    language: 'bash',
    filename: 'terminal',
    code: CLI.signIn,
  },
  {
    title: 'Prove the path',
    body: 'A one-shot against your own key. If this prints “ready”, the gateway, the key and the model alias all work.',
    language: 'bash',
    filename: 'terminal',
    code: CLI.smoke,
  },
] as const;

/** The commands a reader actually types, at the width a page can show. */
const CLI_COMMANDS = [
  { command: 'zaino', what: 'Interactive session in the current directory' },
  { command: 'zaino "refactor this function"', what: 'One-shot; exits when the task is done' },
  { command: 'zaino -p "plan the migration"', what: 'Plan mode — read-only reasoning, no edits' },
  { command: 'zaino --auto-approve false "fix the build"', what: 'Act mode with an approval prompt per tool' },
  { command: 'zaino --json "find TODO comments"', what: 'NDJSON stream, for scripts and jq' },
  { command: 'zaino --worktree "try a rewrite"', what: 'Runs in a throwaway git worktree' },
  { command: 'zaino --id <session-id>', what: 'Resume an earlier session' },
  { command: 'zaino history', what: 'List past sessions; add --json to script it' },
] as const;

const CLI_REQUIREMENTS = [
  { label: 'Runtime', value: `Node.js ${CLI.node} or newer (Bun is not needed)` },
  { label: 'Package', value: `npm: ${CLI.package} · current v${CLI.version}` },
  { label: 'Platforms', value: 'macOS (Apple Silicon, Intel), Linux, Windows — arm64 and x64' },
  { label: 'Account', value: 'Any active Zaino plan (or the 3-day trial)' },
] as const;

/** The four chat aliases. The alias IS the model id — never a vendor name. */
const TIER_ROWS = [
  { tier: 'fast', use: 'Quick edits and small questions', price: '$1.00 in · $5.00 out' },
  { tier: 'smart', use: 'Everyday coding — the default', price: '$3.00 in · $15.00 out' },
  { tier: 'frontier', use: 'Architecture and hard debugging', price: '$15.00 in · $75.00 out' },
  { tier: 'fable', use: 'Long-horizon and creative work', price: '$15.00 in · $75.00 out' },
] as const;

export default async function DownloadPage() {
  const extensionPath = join(DOWNLOADS_DIR, 'zaino-1.0.1.vsix');
  const [size, armSize, intelSize] = await Promise.all([
    sizeLabel(extensionPath),
    sizeLabel(join(DOWNLOADS_DIR, 'zaino-desktop-mac-arm64.dmg')),
    sizeLabel(join(DOWNLOADS_DIR, 'zaino-desktop-mac-x64.dmg')),
  ]);
  // Resolved before render: an async map inside JSX would emit promises as
  // children.
  const macDownloads = [
    { ...MAC_DOWNLOADS[0], size: armSize },
    { ...MAC_DOWNLOADS[1], size: intelSize },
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
            Available now
          </span>
          <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-mkt-ink sm:text-5xl">
            Download Zaino AI
          </h1>
          <p className="mt-4 text-base leading-relaxed text-mkt-muted">
            The CLI for your terminal, the extension for VS Code, or the desktop
            app for macOS. All three run the same agent against the same Zaino
            plan — you pick a tier and sign in once, and it reads your codebase,
            edits files and runs commands with your approval at every step.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#cli"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-mkt-ink px-5 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90"
            >
              <Download className="size-4" aria-hidden />
              Install the CLI
            </a>
            <a
              href="#desktop"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-mkt-line-strong px-5 text-sm font-medium text-mkt-ink transition-colors hover:bg-mkt-surface"
            >
              Desktop app for macOS
            </a>
            <a
              href="#vs-code"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-mkt-line-strong px-5 text-sm font-medium text-mkt-ink transition-colors hover:bg-mkt-surface"
            >
              VS Code extension
            </a>
          </div>
        </header>

        {/* ── The CLI: the primary product, first on the page ───────────── */}
        <section id="cli" aria-labelledby="cli-heading" className="mt-16 scroll-mt-24">
          <h2
            id="cli-heading"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            Zaino AI CLI
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            The agent in your shell, versioned with the gateway. It reads the
            repository you are in, proposes diffs and waits for approval before
            anything is written. The command is{' '}
            <code className="rounded bg-mkt-surface px-1.5 py-0.5 font-mono text-[12px] text-mkt-ink">
              {CLI.binary}
            </code>
            ; the package is{' '}
            <code className="rounded bg-mkt-surface px-1.5 py-0.5 font-mono text-[12px] text-mkt-ink">
              {CLI.package}
            </code>
            .
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-mkt-line px-2.5 py-1 font-mono text-[11px] text-mkt-muted">
              npm install -g {CLI.package}
            </span>
            <span className="text-[13px] text-mkt-muted">
              v{CLI.version} · Node {CLI.node}+ · no Bun
            </span>
          </div>

          <ol className="mt-8 grid gap-7">
            {CLI_STEPS.map((step, i) => (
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
                npm may print an <code className="font-mono text-[12px] text-mkt-ink">allowScripts</code>{' '}
                notice about the postinstall step. It is harmless — the step only
                pre-caches the binary for a faster first start, and the launcher
                finds it without the script. To hide the notice:{' '}
                <code className="font-mono text-[12px] text-mkt-ink">
                  npm config set allow-scripts={CLI.package} --location=user
                </code>
                .
              </p>
            </div>
          </div>

          <h3 className="mt-10 text-sm font-semibold tracking-tight text-mkt-ink">
            The commands you will actually type
          </h3>
          <dl className="mt-4 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {CLI_COMMANDS.map((row) => (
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
            Inside a session, slash commands cover the rest: <code className="font-mono">/model</code>,{' '}
            <code className="font-mono">/settings</code>, <code className="font-mono">/mcp</code>,{' '}
            <code className="font-mono">/compact</code>, <code className="font-mono">/fork</code>,{' '}
            <code className="font-mono">/undo</code>, <code className="font-mono">/history</code>.{' '}
            <code className="font-mono">zaino doctor</code> diagnoses local trouble and{' '}
            <code className="font-mono">zaino update</code> upgrades in place.
          </p>

          <h3 className="mt-10 text-sm font-semibold tracking-tight text-mkt-ink">
            Before you install
          </h3>
          <dl className="mt-4 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {CLI_REQUIREMENTS.map((row) => (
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
            Signing in without a browser
          </h3>
          <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            For CI or a remote box, export a key instead of running{' '}
            <code className="rounded bg-mkt-surface px-1.5 py-0.5 font-mono text-[12px] text-mkt-ink">
              zaino auth
            </code>{' '}
            — the CLI reads it and skips the device flow. Every Zaino key begins
            with <code className="font-mono text-[12px] text-mkt-ink">zn-</code>.
          </p>
          <CodeBlock
            className="mt-3"
            language="bash"
            filename="ci.sh"
            code={`${CLI.ciExport}\n${CLI.smoke}`}
          />
        </section>

        {/* ── Desktop app ───────────────────────────────────────────────── */}
        <section aria-labelledby="desktop" className="mt-16 scroll-mt-24">
          <h2
            id="desktop"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            Zaino AI APP for macOS
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            The full workspace in a window: chat, files and terminal for the
            Zaino Gateway, on your own machine. Requires macOS 10.13 or later.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {macDownloads.map((item) => (
              <a
                key={item.href}
                href={item.href}
                download
                className="group flex items-center justify-between gap-4 rounded-xl border border-mkt-line p-4 transition-colors hover:border-mkt-line-strong hover:bg-mkt-surface"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-mkt-ink">
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-mkt-muted">
                    {item.detail}
                    {item.size ? ` · ${item.size}` : ''} · .dmg
                  </span>
                </span>
                <Download
                  className="size-4 shrink-0 text-mkt-muted transition-colors group-hover:text-mkt-ink"
                  aria-hidden
                />
              </a>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-mkt-line bg-mkt-surface p-4">
            <div className="flex items-start gap-2 text-[13px] leading-relaxed text-mkt-muted">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {/* One text block: a <strong> directly under a flex row becomes a
                  third column, which split the sentence into stripes. */}
              <p>
                These builds are not notarized by Apple yet, so the first launch
                shows “Apple could not verify … is free of malware”. Open System
                Settings → Privacy &amp; Security and choose{' '}
                <strong className="font-semibold text-mkt-ink">Open Anyway</strong>;
                you only need to do this once. If you see “is damaged and can’t
                be opened” instead, you have an older build — download again from
                this page.
              </p>
            </div>
          </div>
        </section>

        {/* ── The extension, below the app ─────────────────────────────── */}
        <section id="vs-code" aria-labelledby="install" className="mt-16 scroll-mt-24">
          <h2
            id="install"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            Or install the VS Code extension
          </h2>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a
              href={EXTENSION_FILE}
              download
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-mkt-ink px-4 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90"
            >
              <Download className="size-4" aria-hidden />
              Download .vsix
            </a>
            <span className="text-[13px] text-mkt-muted">
              v{EXTENSION_VERSION}
              {size ? ` · ${size}` : ''}
            </span>
          </div>
          <ol className="mt-6 grid gap-6">
            {INSTALL_STEPS.map((step, i) => (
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
                        Prefer the terminal? The same file installs with:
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
            Four tiers, one key
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            The same four ids in the CLI (<code className="font-mono text-[12px] text-mkt-ink">--model fast</code>),
            in the extension&rsquo;s picker and over the API. Switch any time;
            usage counts against your plan&rsquo;s token pool.
          </p>
          <dl className="mt-6 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {TIER_ROWS.map((row) => (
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
            Per 1M tokens, USD. Cache reads bill at a tenth of the input rate.
          </p>
        </section>

        {/* ── Requirements ─────────────────────────────────────────────── */}
        <section aria-labelledby="requirements" className="mt-16">
          <h2
            id="requirements"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            Before you install
          </h2>
          <dl className="mt-6 grid gap-0 overflow-hidden rounded-xl border border-mkt-line">
            {REQUIREMENTS.map((row) => (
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
            The download is unsigned, so VS Code may show an unverified-publisher
            prompt. Install only from this page.
          </p>
        </section>

        {/* ── Verify ───────────────────────────────────────────────────── */}
        <section aria-labelledby="verify" className="mt-16">
          <h2
            id="verify"
            className="border-b border-mkt-line pb-3 text-lg font-semibold tracking-tight text-mkt-ink"
          >
            Already installed?
          </h2>
          <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-mkt-muted">
            Confirm the extension is registered, then open the Zaino sidebar from
            the activity bar.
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
              No plan yet? The trial is three days, needs no card, and works in
              all three clients.
            </p>
            <Link
              href="/sign-up"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-mkt-ink px-4 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90"
            >
              Start the trial
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <ZainoFooter />
    </div>
  );
}
