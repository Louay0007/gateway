'use client';

import { RuixenGradientFooter } from '@/components/ui/ruixen-gradient-footer';
import { Ambient } from "@/components/marketing/ambient";
import Logo from '@/assets/logo/logo';
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from '@/lib/whatsapp';
import { WhatsAppIcon } from '@/assets/icons/whatsapp';
import { Button } from "@/components/ui/button";

/**
 * THE ONE FOOTER. This replaces a second implementation
 * (components/marketing/footer.tsx) that lived alongside it and pointed
 * Pricing at a different target — two footers is how a link rots in one
 * place and not the other.
 *
 * EVERY HREF HERE RESOLVES. The previous version linked Status, About,
 * Careers, Blog, Press, Security and Cookies to "#", and Pricing to
 * /#pricing (a section anchor that only exists on the landing hero). A
 * footer link that scrolls nowhere is worse than no link: it reads as a
 * company that stopped finishing things. Pages that do not exist yet are
 * simply absent until they do.
 */
/**
 * `icon` marks a link that leaves the site for a channel rather than a page.
 *
 * Only the WhatsApp row carries one: the mark is what tells a customer the
 * link opens a chat instead of a page on this site, and a second icon beside
 * phone or email would make the column look like a toolbar.
 */
const columns: {
  title: string;
  links: { label: string; href: string; icon?: "whatsapp" }[];
}[] = [
  {
    title: 'Product',
    links: [
      { label: 'Overview', href: '/' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Models', href: '/models' },
      { label: 'Playground', href: '/playground' },
      { label: 'Docs', href: '/docs' },
      { label: 'CLI & extension', href: '/download' },
      { label: 'Changelog', href: '/changelog' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Documentation', href: '/docs' },
      { label: 'Connect your tool', href: '/connect' },
      { label: 'Support', href: 'mailto:team@zaino-ai.com' },
      { label: 'Status', href: '/status' },
      { label: "WhatsApp", href: whatsappLink(), icon: "whatsapp" },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Contact', href: '/contact' },
      { label: `Call ${WHATSAPP_DISPLAY}`, href: `tel:+${WHATSAPP_NUMBER}` },
      { label: 'Sign in', href: '/sign-in' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Refund & Cancellation', href: '/refund-policy' },
    ],
  },
];

export default function ZainoFooter({ onDark = true }: { onDark?: boolean }) {
  return (
    /*
     * `.mkt-on-dark` PINS THE DARK PALETTE FOR THIS SUBTREE.
     *
     * The footer is deliberately black in both themes — a black plinth under
     * a white page is a common and deliberate pattern (Stripe, Vercel) — and
     * it is shared by eleven routes. Pinning the tokens means a theme switch
     * on the landing page cannot restyle the footer of /docs, /pricing,
     * /terms and the rest, so this change stays where it was asked for.
     *
     * It also fixes a latent contrast bug: the wordmark used `tone="auto"`,
     * which resolves to `text-foreground`. On a light <html> that is
     * near-BLACK text on this near-black footer. Pinning `--mkt-ink` inside
     * the scope is what makes `tone="light"` (fixed black) unnecessary and
     * `tone="auto"` correct again — the token it reads is white here.
     *
     * THE LANDING CARRIES THE PLINTH IN SNOW INSTEAD (`onDark={false}`): it
     * is the one page already committed to the artwork's palette, and a
     * black footer would end that palette on a hard cut.
     */
    <RuixenGradientFooter
      className={
        onDark
          ? "mkt-on-dark relative overflow-hidden bg-mkt-bg"
          : "relative overflow-hidden bg-mkt-bg"
      }
    >
      <Ambient />
      <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pt-16">
        <div className="grid gap-10 pb-10 sm:grid-cols-2 lg:grid-cols-6">
          {/* Brand column */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <Logo tone="auto" />
            </div>
            <p className="mt-4 max-w-xs text-sm text-mkt-muted">
              One key, a monthly prompt allowance per plan, and a meter you can audit. Built for developers in Tunisia and the Maghreb, payable by card, or by transfer arranged over WhatsApp.
            </p>
            <div className="mt-6 flex max-w-xs gap-2">
              <input
                type="email"
                aria-label="Email address"
                placeholder="you@company.com"
                className="h-9 w-full rounded-md border border-mkt-line-strong bg-mkt-surface px-3 text-sm text-mkt-ink placeholder:text-mkt-faint focus:border-mkt-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-mkt-accent/40"
              />
              <Button
                type="button"
                size="sm"
                className="shrink-0 bg-mkt-accent text-mkt-accent-ink hover:opacity-90 cursor-pointer"
              >
                Join
              </Button>
            </div>
          </div>

          {/* Link columns */}
          <nav className="grid min-w-0 grid-cols-2 gap-10 text-sm sm:grid-cols-4 lg:col-span-4">
            {columns.map((col) => (
              <div key={col.title} className="min-w-0">
                <h3 className="font-semibold text-mkt-ink">{col.title}</h3>
                <ul className="mt-4 flex flex-col gap-3">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        className="break-words text-mkt-faint transition-colors hover:text-mkt-accent"
                      >
                        {link.icon === "whatsapp" ? (
                          <span className="inline-flex items-center gap-1.5">
                            <WhatsAppIcon className="size-3.5 shrink-0" />
                            {link.label}
                          </span>
                        ) : (
                          link.label
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-mkt-line pt-6 pb-2 text-[13px] text-mkt-faint sm:flex-row">
          <span>© 2026 Zaino AI</span>
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-mkt-accent" />
            All systems normal
          </span>
          <span>Tunis · Remote</span>
        </div>
      </div>

      {/*
       * THE WORDMARK.
       *
       * Full-bleed and painted in `--mkt-ink` rather than a fixed colour:
       * the footer has two grounds (black on ten routes, snow-blue on the
       * landing), so the gradient that fades it into its own background is
       * derived from whichever ink that ground declares. The glyphs are
       * transparent fills clipped to text, so only that gradient is visible.
       *
       * Weight and tracking are the wordmark's: semibold with the same
       * negative tracking the lockup uses above, so the watermark reads as
       * the same logotype enlarged rather than a separate display face.
       *
       * Decorative only — the name is already read by the © line and the
       * lockup above — so it is hidden from assistive tech and never
       * selectable or clickable.
       */}
      <div aria-hidden="true" className="pointer-events-none select-none overflow-hidden">
        <p className="mx-auto w-fit max-w-full -mb-[0.16em] bg-[linear-gradient(to_bottom,color-mix(in_oklch,var(--mkt-ink)_30%,transparent),transparent_78%)] bg-clip-text text-center text-[clamp(6rem,21vw,17rem)] leading-none font-semibold tracking-[-0.03em] text-transparent">
          Zaino AI
        </p>
      </div>
    </RuixenGradientFooter>
  );
}
