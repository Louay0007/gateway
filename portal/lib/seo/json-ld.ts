import { SITE_URL } from '@/lib/site-url';

/**
 * FAQPage JSON-LD. Emitted on `/` and `/faq`, which render the SAME answers.
 *
 * The questions are passed in rather than imported, because the source of
 * truth is a client component (`components/marketing/faq-section.tsx`) that
 * cannot be imported from a server module without pulling GSAP into the
 * server bundle. The page hands its own array down, so the markup can never
 * describe a question the page does not show.
 */
export function faqPageJsonLd(
  items: { question: string; answer: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
    url: `${SITE_URL}/faq`,
  };
}

/** BreadcrumbList for a page, so a SERP shows `zaino-ai.com › Section`. */
export function breadcrumbJsonLd(
  trail: { name: string; path: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((node, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: node.name,
      item: `${SITE_URL}${node.path}`,
    })),
  };
}

/** A tiny component-friendly script tag for one JSON-LD object. */
export function jsonLdScript(data: unknown): string {
  // `<` is escaped so a string in the data can never close the script tag.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/**
 * ItemList of the model tiers, for `/models`.
 *
 * WHY. "which models does zaino have / how much per token" is the query a
 * developer types before signing up, and an answer engine can lift a priced
 * list straight from `ItemList` where it would otherwise have to scrape the
 * cards. Prices pass through as the display strings the page already shows, so
 * the markup cannot quote a rate the page contradicts.
 */
export function modelCatalogJsonLd(
  tiers: { alias: string; tagline: string; inputPerMtok: string; outputPerMtok: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Zaino AI model tiers',
    itemListElement: tiers.map((tier, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Product',
        name: `Zaino AI ${tier.alias}`,
        description: tier.tagline,
        brand: { '@type': 'Brand', name: 'Zaino AI' },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'USD',
          description: `Input ${tier.inputPerMtok} per 1M tokens, output ${tier.outputPerMtok} per 1M tokens.`,
          url: `${SITE_URL}/models`,
          availability: 'https://schema.org/InStock',
        },
      },
    })),
    url: `${SITE_URL}/models`,
  };
}
