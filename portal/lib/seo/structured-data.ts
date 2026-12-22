import { SITE_URL } from '@/lib/site-url';
import { POOL_PLANS } from '@/components/docs/docs-data';

/**
 * Structured data — the machine-readable description of the product.
 *
 * WHY THIS EXISTS, AND WHY IT IS ORGANIZATION+SOFTWAREAPPLICATION+OFFERS in
 * one graph. Search engines and, increasingly, answer engines (ChatGPT search,
 * Perplexity, Google AI Overviews) do not read marketing prose the way a
 * human does; they look for an entity with a name, a publisher, a thing it
 * sells, and the prices. Without `Organization`, the brand has no canonical
 * entity to attach to — a query for "zaino ai" gets confused with unrelated
 * "zaino" results. Without `SoftwareApplication`, there is no statement of
 * WHAT this is (an API, not a leather bag). Without `Offer`s, an answer engine
 * asked "how much does Zaino cost" has to guess or omit.
 *
 * The graph is emitted once, on the landing page, and `@id`-linked so a
 * validator reads one entity rather than three unrelated blobs. Everything is
 * derived from real values (`SITE_URL`, `POOL_PLANS`) so the markup can never
 * advertise a price the product does not charge.
 *
 * DELIBERATELY ABSENT: aggregator artefact. `aggregateRating` must not be
 * invented — a fabricated review is both a Google structured-data violation
 * and a lie, and the product has no ratings to cite.
 */
export function structuredDataGraph(): Record<string, unknown> {
  const orgId = `${SITE_URL}/#organization`;
  const appId = `${SITE_URL}/#software`;

  const offers = POOL_PLANS.map((plan) => ({
    '@type': 'Offer',
    name: `${plan.label} plan`,
    description: `${plan.promptsLabel} per month (one message you send is one prompt), ${plan.maxKeys} API keys, models: ${plan.models.join(', ')}.`,
    price: (plan.priceUsdCents / 100).toFixed(2),
    priceCurrency: 'USD',
    availability: 'https://schema.org/InStock',
    url: `${SITE_URL}/pricing`,
  }));

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': orgId,
        name: 'Zaino AI',
        alternateName: 'Zaino',
        url: SITE_URL,
        logo: `${SITE_URL}/icon.png`,
        description:
          'Zaino AI is an LLM gateway offering one OpenAI- and Anthropic-compatible API for every model, with usage-based token limits and paid plans arranged over WhatsApp.',
        sameAs: [],
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: 'Zaino AI',
        publisher: { '@id': orgId },
        inLanguage: 'en',
      },
      {
        '@type': 'SoftwareApplication',
        '@id': appId,
        name: 'Zaino AI',
        applicationCategory: 'DeveloperApplication',
        applicationSubCategory: 'LLM API gateway',
        operatingSystem: 'Any (HTTP API)',
        url: SITE_URL,
        description:
          'A single API key and one shared token pool, speaking the OpenAI and Anthropic wire formats natively, so existing SDKs and tools work unchanged.',
        publisher: { '@id': orgId },
        offers,
      },
    ],
  };
}
