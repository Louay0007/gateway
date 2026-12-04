import { describe, expect, it } from "vitest";

import robots from "@/app/robots";
import { SITE_URL } from "@/lib/site-url";
import { FAQ_ITEMS } from "@/lib/content/faq";
import { faqPageJsonLd, jsonLdScript } from "@/lib/seo/json-ld";
import { structuredDataGraph } from "@/lib/seo/structured-data";
import { isPublicPage } from "@/lib/security/route-policy";

/**
 * SEO / GEO contract. These are the things that, when they break, break
 * silently — a page still renders, but the crawler sees the wrong thing.
 */
describe("seo — robots admits AI answer engines", () => {
  const r = robots();
  const rules = Array.isArray(r.rules) ? r.rules : [r.rules];

  it("names the crawlers that drive GEO", () => {
    const uas = rules.map((x) => (x as { userAgent?: string | string[] }).userAgent);
    for (const bot of ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"]) {
      expect(uas).toContain(bot);
    }
  });

  it("never lets a named crawler reach the signed-in product", () => {
    for (const rule of rules) {
      const disallow = (rule as { disallow?: string[] }).disallow ?? [];
      expect(disallow).toContain("/chat");
      expect(disallow).toContain("/dashboard/");
    }
  });

  it("points at the sitemap on the canonical host", () => {
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});

describe("seo — structured data", () => {
  const graph = structuredDataGraph() as { "@graph": { "@type": string }[] };

  it("declares the entity, the site and the product exactly once each", () => {
    const types = graph["@graph"].map((n) => n["@type"]);
    expect(types.filter((t) => t === "Organization")).toHaveLength(1);
    expect(types.filter((t) => t === "SoftwareApplication")).toHaveLength(1);
    expect(types).toContain("WebSite");
  });

  it("prices every offer and invents no rating", () => {
    const app = graph["@graph"].find(
      (n) => n["@type"] === "SoftwareApplication",
    ) as unknown as { offers: { price: string }[]; aggregateRating?: unknown };
    expect(app.offers.length).toBeGreaterThan(0);
    for (const o of app.offers) expect(o.price).toMatch(/^\d+\.\d{2}$/);
    expect(app.aggregateRating).toBeUndefined();
  });

  it("escapes < so data cannot close the script tag", () => {
    const s = jsonLdScript({ evil: "</script><script>alert(1)" });
    expect(s).not.toContain("</script>");
    expect(s).toContain("\\u003c");
  });
});

describe("seo — faq", () => {
  it("emits one Question per answer, verbatim for quoting", () => {
    const ld = faqPageJsonLd(FAQ_ITEMS) as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(ld.mainEntity).toHaveLength(FAQ_ITEMS.length);
    expect(ld.mainEntity[0]?.acceptedAnswer.text).toBe(FAQ_ITEMS[0]?.answer);
  });
});

describe("seo — bot-facing files are fetchable with no cookie", () => {
  // Regression: these pass through the proxy, so a missing PUBLIC_PAGES entry
  // sent Googlebot and social unfurlers to /sign-in (307) instead of the file.
  it.each([
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
    "/opengraph-image",
    "/twitter-image",
    "/opengraph-image.png",
    "/refund-policy",
  ])("%s is public", (path) => {
    expect(isPublicPage(path)).toBe(true);
  });
});
