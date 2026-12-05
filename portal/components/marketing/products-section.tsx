'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Ambient } from '@/components/marketing/ambient';
import {
  CLI,
  EXTENSION_FILE,
  EXTENSION_VERSION,
} from '@/lib/content/clients';

gsap.registerPlugin(ScrollTrigger);

/**
 * The two clients, side by side, directly above pricing.
 *
 * WHY THIS EXISTS. The products were scattered: the extension lived at the
 * bottom of /download and the CLI was documented nowhere on the marketing
 * site, so a visitor reading the landing page learned the API existed but not
 * that there was a terminal to install. Two panels answer the question
 * pricing raises — "and where do I actually use this?" — one section before
 * it is asked.
 *
 * WHAT IT MAY CLAIM. Both panels describe the same thing: the agent runs on
 * the visitor's machine against the Zaino gateway. Neither says it works
 * with nothing installed, because that is not true — the extension needs VS
 * Code and the CLI needs Node 22+.
 *
 * THE MOTION is one orchestrated moment, not four hover effects. Each panel
 * owns a terminal surface; on entering the viewport the two of them "run",
 * one inside the editor and one in the shell. The caret, the streaming text
 * and the file tree are one timeline so the panels read as two views of one
 * product rather than two cards.
 */

/** The two panel faces. Kept here rather than inline so the GSAP selectors
 *  and the markup cannot disagree about a class name. */
const PANEL = 'mkt-product-panel';

type Line = { kind: 'prompt' | 'think' | 'out'; text: string };

/** Authored demonstration content: what the agent actually shows for a
 *  request like this. Ordinary work, not a benchmark. */
const EXTENSION_LINES: Line[] = [
  { kind: 'prompt', text: 'add a rate limit to the keys route' },
  { kind: 'think', text: 'reading lib/keys/route.ts' },
  { kind: 'think', text: 'editing 2 files' },
  { kind: 'out', text: '+ per-key sliding window, 429 with Retry-After' },
];

/**
 * The CLI panel's transcript.
 *
 * It shows the install line, not a fabricated session: the shipped command is
 * `npm install -g zaino-ai`, and a card that shows a prompt before the tool
 * exists teaches nothing. The two lines under it are the real first run —
 * sign in, then the one-shot smoke test from the CLI's own docs.
 */
const CLI_LINES: Line[] = [
  { kind: 'prompt', text: 'npm install -g zaino-ai' },
  { kind: 'think', text: 'zaino auth · approve in the browser' },
  { kind: 'out', text: 'zaino "reply with the single word: ready"' },
];

function Terminal({ lines }: { lines: Line[] }) {
  return (
    // Fixed dark surface, not a token: a terminal is a terminal in both
    // themes, and the panel it sits in is white in light mode.
    <div className="mkt-product-term relative overflow-hidden rounded-xl border border-white/10 bg-[#0a0a12] p-4 font-mono text-[12px] leading-[1.75] text-white/70 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)]">
      <div
        aria-hidden
        className="mb-3 flex items-center gap-1.5 border-b border-white/[0.07] pb-2.5"
      >
        <span className="size-2 rounded-full bg-white/15" />
        <span className="size-2 rounded-full bg-white/15" />
        <span className="size-2 rounded-full bg-white/25" />
        <span className="ml-2 text-[10px] uppercase tracking-[0.14em] text-white/35">
          zaino
        </span>
      </div>
      {lines.map((l, i) => (
        <p
          key={i}
          className={
            l.kind === 'prompt'
              ? 'mkt-term-line flex gap-2 text-white'
              : l.kind === 'out'
                ? 'mkt-term-line text-[#a558fb]'
                : 'mkt-term-line text-white/45'
          }
        >
          {l.kind === 'prompt' ? (
            <span aria-hidden className="select-none text-[#a558fb]">
              ›
            </span>
          ) : null}
          <span>{l.text}</span>
        </p>
      ))}
      <span
        aria-hidden
        className="mkt-term-caret mt-0.5 inline-block h-3 w-[7px] translate-y-[2px] bg-[#a558fb]"
      />
    </div>
  );
}

/** Autonomy note: this is the one motion the section is built around, so it
 *  is orchestrated here rather than left to per-element hover states. */
export default function ProductsSection({ className }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    const ctx = gsap.context(() => {
      // The two headings arrive first, then the panels lift — a small stagger
      // so the eye lands on the words before the machines.
      gsap.from('.mkt-product-head', {
        y: 18,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      });

      gsap.from('.mkt-product-panel', {
        y: 34,
        opacity: 0,
        duration: 0.85,
        ease: 'power3.out',
        stagger: 0.12,
        delay: 0.12,
        scrollTrigger: { trigger: el, start: 'top 78%', once: true },
      });

      // The signature moment: both terminals type the same request. Lines are
      // masked by their own width so text "streams" instead of fading in.
      el.querySelectorAll<HTMLElement>('.mkt-product-term').forEach((term) => {
        const lines = term.querySelectorAll<HTMLElement>('.mkt-term-line');
        gsap.set(lines, { opacity: 0 });
        const tl = gsap.timeline({
          scrollTrigger: { trigger: term, start: 'top 88%', once: true },
        });
        lines.forEach((line, i) => {
          tl.fromTo(
            line,
            { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
            {
              clipPath: 'inset(0 0% 0 0)',
              duration: 0.5 + Math.min(line.textContent!.length, 60) * 0.006,
              ease: 'none',
            },
            i === 0 ? 0.15 : '>-0.28',
          );
        });
        tl.fromTo(
          term.querySelector('.mkt-term-caret'),
          { opacity: 1 },
          { opacity: 0, repeat: -1, yoyo: true, duration: 0.6, ease: 'steps(1)' },
          '<',
        );
      });

      // The hairline between the panels draws once, tying them together.
      gsap.from('.mkt-product-spine', {
        scaleY: 0,
        transformOrigin: 'top center',
        duration: 1.1,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 70%', once: true },
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    // `lg:px-36` reserves the two side rails the props sit in, so the
    // decoration can never overlap the heading or the cards.
    <section
      aria-labelledby="clients-heading"
      className={`relative mx-auto max-w-[78rem] overflow-x-clip px-4 py-20 sm:px-6 lg:px-36 ${className ?? ''}`}
    >
      <Ambient />

      {/* Seasonal cut-outs. They sit in a fixed-width rail on each side of
          the content column (see the `lg:px-36` on the wrapper below), so
          they can never land on the copy — no negative offsets, no guessing
          at breakpoints. `aria-hidden` and pointer-events-none: decoration. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-36 lg:block"
      >
        <img
          src="/hero/deco/snowman.svg"
          alt=""
          width={168}
          height={236}
          className="absolute left-3 top-40 w-[132px] select-none drop-shadow-[0_18px_26px_rgba(20,36,47,0.10)]"
        />
        <img
          src="/hero/deco/sock.svg"
          alt=""
          width={96}
          height={96}
          className="absolute left-8 top-16 w-[74px] -rotate-12 select-none"
        />
      </div>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-36 lg:block"
      >
        <img
          src="/hero/deco/mitten.svg"
          alt=""
          width={104}
          height={104}
          className="absolute right-4 top-24 w-[84px] rotate-6 select-none"
        />
        <img
          src="/hero/deco/sleigh.svg"
          alt=""
          width={2586}
          height={260}
          className="absolute right-0 top-[26rem] w-[230px] select-none opacity-55"
        />
      </div>

      <div ref={root} className="relative">
        <div className="max-w-[46ch]">
          <h2
            id="clients-heading"
            className="font-sans text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-mkt-ink sm:text-4xl"
          >
            Two places it runs.
            <span className="mt-1 block text-mkt-muted">One key in both.</span>
          </h2>
          <p className="mkt-product-head mt-4 text-sm leading-relaxed text-mkt-muted">
            The same gateway answers from a VS Code panel and from a terminal.
            No config to copy, no second account.
          </p>
        </div>

        <div className="relative mt-10 grid gap-4 lg:mt-12 lg:grid-cols-[1fr_1px_1fr] lg:gap-0">
          {/* ── Editor ─────────────────────────────────────────────── */}
          <article className={`${PANEL} group relative`}>
            <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-mkt-line bg-mkt-surface p-6 sm:p-7">
              <div className="flex items-center gap-3">
                {/* The official Visual Studio Code icon, from the product's
                    own apple-touch-icon. It already carries its own blue, so
                    it sits on the panel surface untinted rather than in a
                    token-coloured tile. `h-6 w-6` with `object-contain` keeps
                    the glyph's optical size even with the icon's padding. */}
                <img
                  src="/logos/vscode.png"
                  alt="Visual Studio Code"
                  width={26}
                  height={26}
                  className="size-[26px] shrink-0 object-contain"
                />
                <h3 className="text-base font-semibold tracking-tight text-mkt-ink">
                  VS Code extension
                </h3>
                <span className="ml-auto rounded-full border border-mkt-line px-2 py-0.5 font-mono text-[10px] text-mkt-faint">
                  v{EXTENSION_VERSION}
                </span>
              </div>

              <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-mkt-muted">
                A Zaino panel inside the editor you already have open. It reads
                the worktree, proposes diffs, and waits for your approval before
                anything is written.
              </p>

              <div className="mt-6 flex-1">
                <Terminal lines={EXTENSION_LINES} />
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                <a
                  href={EXTENSION_FILE}
                  download
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-mkt-ink px-4 text-sm font-medium text-mkt-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A558FB]"
                >
                  Download .vsix
                </a>
                <Link
                  href="/download#vs-code"
                  className="text-[13px] text-mkt-muted underline-offset-4 transition-colors hover:text-mkt-ink hover:underline"
                >
                  Install in three steps
                </Link>
              </div>
            </div>
          </article>

          {/* The spine only exists on the wide layout, where the two panels
              sit beside each other rather than stacked. */}
          <div
            aria-hidden
            className="mkt-product-spine hidden bg-mkt-line lg:block"
          />

          {/* ── CLI ─────────────────────────────────────────────────── */}
          <article className={`${PANEL} group relative`}>
            <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-mkt-line bg-mkt-surface p-6 sm:p-7 lg:ml-px">
              <div className="flex items-center gap-3">
                {/* The brand mark, seated exactly as the navbar seats it — a
                    white glyph on its own black tile with a specular hairline.
                    Hand-drawing a "Z" in SVG here produced a different letter
                    than the logo, which reads as a second brand. */}
                <span
                  aria-hidden
                  className="relative flex size-[26px] shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-black ring-1 ring-black/40 ring-inset dark:ring-white/12"
                >
                  <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/22" />
                  <img
                    src="/logo/zaino-curved-z-white.png"
                    alt=""
                    width={17}
                    height={17}
                    className="relative object-contain"
                  />
                </span>
                <h3 className="text-base font-semibold tracking-tight text-mkt-ink">
                  Zaino CLI
                </h3>
                <span className="ml-auto rounded-full border border-mkt-line px-2 py-0.5 font-mono text-[10px] text-mkt-faint">
                  v{CLI.version}
                </span>
              </div>

              <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-mkt-muted">
                The same agent in your terminal. It reads the repo, proposes
                diffs and waits for approval before anything is written — one
                key, no editor or browser required.
              </p>

              <div className="mt-6 flex-1">
                <Terminal lines={CLI_LINES} />
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link
                  href="/download#cli"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-mkt-line-strong px-4 text-sm font-medium text-mkt-ink transition-colors hover:bg-mkt-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A558FB]"
                >
                  Install the CLI
                  <svg
                    aria-hidden
                    viewBox="0 0 12 12"
                    className="size-3 stroke-current"
                    fill="none"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4" />
                  </svg>
                </Link>
                <span className="font-mono text-[12px] text-mkt-muted">
                  npm i -g zaino-ai
                </span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
