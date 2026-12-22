/**
 * Root layout — the app shell every route inherits.
 *
 * Owns the three things that must exist exactly once: the document
 * (`<html>`/`<body>`), the font variables, and the global stylesheet.
 * Everything else is per-route-group (see `app/(marketing)` for the
 * public site, `app/(app)` for the signed-in product when it lands).
 */

import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { cn } from '@/lib/utils';
import { ThemeProvider } from '@/components/theme-provider';
import { I18nProvider } from '@/lib/i18n/client';
import { getLocale } from '@/lib/i18n/server';
import { structuredDataGraph } from '@/lib/seo/structured-data';
import { jsonLdScript } from '@/lib/seo/json-ld';
import './globals.css';

/**
 * Inter, self-hosted by next/font (SIL OFL — safe to embed, no CDN
 * request, no layout shift).
 *
 * Why Inter and not Apple's SF Pro: SF Pro's licence forbids embedding
 * the font files in software or websites, so it cannot be shipped as a
 * web font. The stack in globals.css therefore puts `-apple-system`
 * FIRST — Apple visitors render the real SF Pro from their own system —
 * and Inter (the open, metrically-adjacent substitute designed for
 * exactly this) carries everyone else. The result is the SF Pro look
 * everywhere and Apple's own SF Pro on Apple devices, legally.
 */
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

/**
 * The viewport is declared rather than left to Next's default.
 *
 * `viewportFit: 'cover'` is what makes `env(safe-area-inset-*)` resolve to a
 * real value on a notched iPhone — without it the composer's bottom edge
 * sits under the home indicator. `interactiveWidget: 'resizes-content'`
 * makes the on-screen keyboard shrink the layout viewport instead of
 * overlaying it, which is what keeps the composer above the keyboard rather
 * than behind it.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://zaino-ai.com'),
  applicationName: 'Zaino AI',
  title: {
    default: 'Zaino AI — One API for Every Model',
    // A page supplies only its own name; the brand is appended once here.
    // Pages must NOT spell out "| Zaino AI" in their own title or the brand
    // renders twice ("FAQ | Zaino AI | Zaino AI"). The template is the single
    // place the suffix lives.
    template: '%s | Zaino AI',
  },
  description:
    'A single OpenAI- and Anthropic-compatible API for every model, with usage-based limits, instant keys, and paid plans arranged over WhatsApp.',
  keywords: [
    'LLM gateway',
    'OpenAI compatible API',
    'Anthropic compatible API',
    'API for every model',
    'AI API Tunisia',
    'WhatsApp plan activation',
    'LLM API access',
    'token-based pricing',
    'zaino ai',
  ],
  authors: [{ name: 'Zaino AI', url: 'https://zaino-ai.com' }],
  creator: 'Zaino AI',
  publisher: 'Zaino AI',
  alternates: { canonical: '/' },
  // Icons come from this directory's file conventions — favicon.ico,
  // icon.png, apple-icon.png — which Next tags with the hash its route needs.
  // Do NOT add an `icons` key here: hand-writing `{ icon: '/icon', apple:
  // '/apple-icon' }` overrode those tags with extension-less paths that 404
  // in Next 16, so production served a broken favicon.
  openGraph: {
    type: 'website',
    siteName: 'Zaino AI',
    locale: 'en_US',
    url: 'https://zaino-ai.com',
    title: 'Zaino AI — One API for Every Model',
    description:
      'A single OpenAI- and Anthropic-compatible API for every model, with usage-based limits, instant keys, and paid plans arranged over WhatsApp.',
  },
  twitter: {
    card: 'summary_large_image',
    site: '@zainoai',
    creator: '@zainoai',
    title: 'Zaino AI — One API for Every Model',
    description:
      'One OpenAI- and Anthropic-compatible API for every model. Usage-based limits, instant keys, paid plans arranged over WhatsApp.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  category: 'technology',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The locale is decided once, on the server, from the cookie. Reading it
  // here is what keeps `<html lang>` and every server component's copy in
  // agreement — and what makes the client provider hydrate with the same
  // value instead of flashing the default language.
  const { locale, tag } = await getLocale();

  return (
    <html
      lang={tag}
      className={inter.variable}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {/* Organization + WebSite + SoftwareApplication, once for the whole
            app. Search and answer engines read this instead of guessing what
            the product is or what it costs — see lib/seo/structured-data.ts. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(structuredDataGraph()) }}
        />
        <I18nProvider locale={locale}>
          <ThemeProvider>{children}</ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
