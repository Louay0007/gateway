'use client';

import Link from 'next/link';
import { Monitor } from 'lucide-react';
import { MacbookPro } from '@/components/ui/macbook-pro';
import IPhoneMockup from '@/components/ui/iphone-mockup';
import { Ambient } from '@/components/marketing/ambient';
import { ZainoCliIcon, ZainoVsCodeIcon } from '@/components/marketing/zaino-device-icons';
import { TextReveal } from '@/components/shadcn-space/animated-text/animated-text-06';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/client';

const APP_STORE_URL =
  'https://apps.apple.com/us/app/zaino-open-webui-client/id6749840287';
const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.zainoai.app';

/**
 * Desktop + mobile, as one section.
 *
 * These were two separate sections — a MacBook with copy on its left, then
 * an iPhone with copy on its right — so the landing page showed the same
 * product twice and asked the visitor to scroll through two near-identical
 * pitches. Merging them puts the two mockups on ONE line, bottoms aligned,
 * beside a single copy block, which is also how the product actually works:
 * the same workspace, two screens.
 *
 * The phone is rendered at its natural 417×876 (iPhone 15 Pro frame) and
 * scaled by a CSS variable inside `.zaino-phone`. That matters: the
 * IPhoneMockup component keeps its unscaled layout box when given a `scale`
 * prop, which previously left ~500px of empty space under the phone and was
 * why the old section was 1151px tall. Sizing the wrapper to the scaled
 * frame lets `items-end` align the two devices honestly.
 */
export default function DevicesSection({ className }: { className?: string }) {
  const t = useT();
  return (
    <section
      className={cn(
        'relative mx-auto max-w-6xl overflow-hidden px-4 py-16 sm:px-6 lg:px-8',
        className,
      )}
    >
      <Ambient />
      <style>{`
        @keyframes device-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-12px); }
        }

        /* 417 × 876 is the iPhone 15 Pro frame including its bezel. The
           wrapper is the SCALED size, so it participates in layout and the
           two devices can share a baseline. */
        .zaino-phone {
          --phone-s: 0.18;
          width: calc(417px * var(--phone-s));
          height: calc(876px * var(--phone-s));
        }
        .zaino-phone-scale {
          transform: scale(var(--phone-s));
          transform-origin: top left;
        }
        @media (min-width: 640px) {
          .zaino-phone { --phone-s: 0.24; }
        }
        @media (min-width: 1024px) {
          .zaino-phone { --phone-s: 0.285; }
        }
      `}</style>

      <div className="flex flex-col items-center gap-10 lg:flex-row lg:gap-14">
        {/* ── One pitch, both screens ─────────────────────────────── */}
        <div className="relative flex w-full flex-col justify-center space-y-4 lg:w-1/2">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-mkt-faint uppercase">
            {t('mkt.devices.eyebrow')}
          </p>
          <TextReveal
            text={t('mkt.devices.p1')}
            mode="word"
            as="p"
            delay={0.2}
            stagger={0.04}
            duration={0.6}
            blur="6px"
            y={8}
            className="relative text-base leading-relaxed text-mkt-muted sm:text-lg"
          />
          <TextReveal
            text={t('mkt.devices.p2')}
            mode="word"
            as="p"
            delay={0.8}
            stagger={0.04}
            duration={0.6}
            blur="6px"
            y={8}
            className="relative text-base font-medium leading-relaxed text-mkt-ink sm:text-lg"
          />

          <div className="flex items-center gap-4 pt-2">
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="transition-opacity hover:opacity-100"
            >
              <img
                src="/images/app-store-badge.svg"
                alt={t('mkt.devices.appStoreAlt')}
                className="h-10 opacity-80 transition-opacity hover:opacity-100"
              />
            </a>
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="transition-opacity hover:opacity-100"
            >
              <img
                src="/images/google-play-badge.svg"
                alt={t('mkt.devices.playStoreAlt')}
                className="h-10 opacity-80 transition-opacity hover:opacity-100"
              />
            </a>
          </div>

          {/* Said plainly beside the store badges rather than left implied:
              both apps are still being built, so a visitor who taps a badge
              should know what they are getting before they land in a store. */}
          <p className="pt-1 text-xs leading-relaxed text-mkt-faint">
            {t('mkt.devices.underWork')}
          </p>

          {/* ── What IS shipping: the CLI and the editor extension ───────
              Two products that already run, each with its own mark and a
              button that routes to its own page. The section is about
              screens, but these are the surfaces a visitor can use today,
              so they belong beside the badges rather than in a footnote. */}
          <div className="grid gap-3 pt-4 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-xl border border-mkt-line bg-mkt-surface/70 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-mkt-line bg-mkt-bg text-mkt-ink">
                <ZainoCliIcon className="size-7" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-tight text-mkt-ink">{t('mkt.devices.cli')}</p>
                <p className="text-xs leading-relaxed text-mkt-muted">
                  {t('mkt.devices.cliStatus')}
                </p>
              </div>
              <Link
                href="/cli"
                className="shrink-0 rounded-full border border-mkt-line px-3 py-1.5 text-xs font-medium text-mkt-ink transition-colors hover:bg-mkt-ink hover:text-mkt-bg"
              >
                {t('mkt.devices.open')}
              </Link>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-mkt-line bg-mkt-surface/70 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-mkt-line bg-mkt-bg text-mkt-ink">
                <ZainoVsCodeIcon className="size-7" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-tight text-mkt-ink">
                  {t('mkt.devices.vscode')}
                </p>
                <p className="text-xs leading-relaxed text-mkt-muted">{t('mkt.devices.vscodeStatus')}</p>
              </div>
              <Link
                href="/download#vs-code"
                className="shrink-0 rounded-full border border-mkt-line px-3 py-1.5 text-xs font-medium text-mkt-ink transition-colors hover:bg-mkt-ink hover:text-mkt-bg"
              >
                {t('mkt.devices.install')}
              </Link>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-mkt-line bg-mkt-surface/70 p-3 sm:col-span-2">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-mkt-line bg-mkt-bg text-mkt-ink">
                <Monitor className="size-6" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-tight text-mkt-ink">{t('mkt.devices.desktop')}</p>
                <p className="text-xs leading-relaxed text-mkt-muted">{t('mkt.devices.desktopStatus')}</p>
              </div>
              <a
                href="https://agent.zaino-ai.com"
                className="shrink-0 rounded-full border border-mkt-line px-3 py-1.5 text-xs font-medium text-mkt-ink transition-colors hover:bg-mkt-ink hover:text-mkt-bg"
              >
                {t('mkt.devices.open')}
              </a>
            </div>
          </div>
        </div>

        {/* ── Both mockups, one line, bottoms aligned ─────────────── */}
        <div className="flex w-full items-end justify-center gap-3 sm:gap-5 lg:w-1/2 lg:gap-4">
          <div
            className="w-[70%] max-w-[520px] sm:w-[72%] lg:w-[76%]"
            style={{
              animation: 'device-float 6s ease-in-out infinite',
              willChange: 'transform',
              transform: 'translateZ(0)',
            }}
          >
            <MacbookPro
              src="/images/zaino-desktop-app.png"
              className="h-auto w-full drop-shadow-2xl"
            />
          </div>

          <div
            className="zaino-phone relative shrink-0 drop-shadow-2xl"
            style={{
              animation: 'device-float 6s ease-in-out -2.5s infinite',
              willChange: 'transform',
              transform: 'translateZ(0)',
            }}
          >
            <div className="zaino-phone-scale">
              <IPhoneMockup
                model="15-pro"
                color="space-black"
                scale={1}
                wallpaper="/images/zaino-iphone-screen.png"
                wallpaperFit="cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
