import type { Metadata } from 'next';
import SiteNav from '@/components/marketing/site-nav';
import Hero33 from '@/components/shadcn-space/blocks/hero-33/hero';
import { Ambient } from '@/components/marketing/ambient';
import { LogoCloud } from '@/components/ui/logo-cloud-3';
import { WhatYouGet } from '@/components/marketing/what-you-get';
import AnimatedBeamSection from '@/components/marketing/animated-beam-section';
import DevicesSection from '@/components/marketing/devices-section';
import ProductsSection from '@/components/marketing/products-section';
import UptimeSection from '@/components/marketing/uptime-section';
import TeamSection from '@/components/marketing/team-section';
import PricingComponent from '@/components/ui/interactive-pricing-component';
import FaqSection from '@/components/marketing/faq-section';
import CTA from '@/components/shadcn-space/blocks/cta-01/cta';
import ZainoFooter from '@/components/marketing/zaino-footer';

export const metadata: Metadata = {
  // absolute: the homepage IS the brand line; the root template would
  // otherwise append "| Zaino AI" to a title that already ends with it.
  title: { absolute: 'Zaino AI — One API for Every Model' },
  description:
    'OpenAI- and Anthropic-compatible endpoints, one monthly prompt allowance, instant keys, and card or transfer payment.',
  alternates: { canonical: "/" },
};

const logos = [
  {
    src: "https://cdn.21st.dev/assets/mirror/bd/bdf5f3ae72bcfda892a686c03b7932985c694e9a9828643c980601bbc9e53cb4.svg",
    alt: "Nvidia Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/31/319eeae853dd1af99d442b6c16b6c38dc52a66a719f8e502c65f85d26255cbd3.svg",
    alt: "Supabase Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/2b/2bcdd4124223e3bf8e66bc08ce0ac32a6cc42ffe3584bbecfd377847176a188d.svg",
    alt: "OpenAI Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/fc/fc7b090ebcfc468d24a1dc482b2db1fcbfd99ca14568552a30ce553d6dda7fcb.svg",
    alt: "Turso Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/56/5624b7c243ac8d60e848fb5ea222ec932c1600df54a2762238b37498372fb0c8.svg",
    alt: "Vercel Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/90/90f01a9537335666282ae5acc80bd4305f86d085a92d60904c3aa3ccc4414570.svg",
    alt: "GitHub Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/e8/e8514b1206f79e1abdafcc1d2632393cc7cfbcbbe25426ac5143b17b184b56b8.svg",
    alt: "Claude AI Logo",
  },
  {
    src: "https://cdn.21st.dev/assets/mirror/96/96517bce3574d648280ff639d01d9889f354b488b3f826db5df746d730232a0c.svg",
    alt: "Clerk Logo",
  },
];

/**
 * Force light mode on the landing page only.
 *
 * The page's palette now comes from the artwork (see `.mkt-christmas` in
 * globals.css), which is a light surface. The script runs before first
 * paint so a visitor whose saved preference is dark never sees dark-mode
 * form fields or popovers flash inside the cream page. Other marketing
 * routes keep respecting the saved preference.
 */
const forceLightScript = `
(function(){
  var h = document.documentElement;
  h.classList.add('light');
  h.classList.remove('dark');
  try { localStorage.setItem('theme', 'light'); } catch(e){}
})();
`;

/**
 * The landing page.
 *
 * The landing page is the front door for EVERYONE, signed in or not. It
 * used to redirect a live session to /chat, which meant a returning
 * customer could never see the site they were paying for, and the root URL
 * had no stable public meaning. The way into the product is the navbar's
 * "Open chat" button plus the account avatar; no redirect.
 */
export default function LandingPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: forceLightScript }} />
      <div className="mkt-christmas min-h-dvh bg-mkt-bg text-mkt-ink">
        <SiteNav tone="light" />
        <main className="relative bg-mkt-bg">
          <div className="relative z-10">
            <Hero33 />

            <div className="relative">
              {/* Falling snow, as a tiling pattern rather than hundreds of
                  animated nodes: one background image the compositor scrolls
                  for free. It is anchored to the block that FOLLOWS the hero,
                  not to a `svh` multiple — the hero is ~2.4 screens tall on a
                  phone, so any viewport-based offset left a bare band of blue
                  under it. Masked at both ends so it fades in under the
                  artwork's snow and out above the footer. */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 bg-[url('/hero/deco/snow.svg')] bg-[length:320px_320px] opacity-90 [mask-image:linear-gradient(to_bottom,transparent,black_5%,black_94%,transparent)]"
              />

              <div className="relative">
                <section className="relative overflow-hidden px-4 py-16 sm:px-6 lg:px-8">
                  <Ambient />
                  <div className="mx-auto max-w-7xl">
                    <p className="mx-auto max-w-md text-center text-sm text-mkt-faint">
                      {/* Not "trusted by": these are the vendors the stack is
                          BUILT ON (and the model vendors this gateway speaks
                          to), not customers who endorse it. The old line read
                          as social proof that the logos cannot support — a
                          claim about other companies' endorsement is not one
                          to make loosely on a public front page. */}
                      Speaks the same protocols as
                    </p>
                    <div className="mt-6">
                      <LogoCloud logos={logos} />
                    </div>
                  </div>
                </section>

                <WhatYouGet />
                <AnimatedBeamSection />
                <DevicesSection />
                <ProductsSection />
                <UptimeSection />
                <TeamSection />
                <PricingComponent />
                <FaqSection />
                <CTA />
                <ZainoFooter onDark={false} />
              </div>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
