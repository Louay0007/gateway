import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site-url";

/**
 * Robots directives — tells crawlers what to index, and LLM answer engines
 * that the public documentation is theirs to read.
 *
 * ALLOW EVERYTHING EXCEPT AUTH-GATED AND MACHINE ROUTES. The sitemap already
 * excludes the private surfaces; the explicit Disallow stops a crawler
 * finding them through link-following or parameter probing.
 *
 * WHY A SEPARATE AI-CRAWLER GROUP. GEO — being correctly described by ChatGPT
 * search, Perplexity, Claude and Google's AI surfaces — depends on those
 * crawlers being allowed to fetch the docs, pricing and FAQ. They obey
 * `robots.txt`, and a site that does not name them leaves it to a default
 * some of them read as "ask again later". Naming them with the SAME allow/
 * disallow set as `*` is explicit consent without opening a private surface:
 * GPTBot, ClaudeBot, PerplexityBot, Google-Extended (the Gemini/AI-Overviews
 * opt-in, separate from Googlebot), CCBot (Common Crawl) and Applebot-Extended.
 * None is given a path the `*` group does not already permit.
 *
 * `/chat` IS DISALLOWED. It is the signed-in product; to a crawler it is a
 * redirect wall, and indexing it would put a login screen in search results.
 */
const PRIVATE = [
  "/admin/",
  "/dashboard/",
  "/checkout/",
  "/device/",
  "/api/",
  "/billing/",
  "/share/",
  "/chat",
  "/sign-in",
  "/sign-up",
  "/reset-password",
  "/verify-email",
];

const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "PerplexityBot",
  "Google-Extended",
  "CCBot",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  const base = SITE_URL;

  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      ...AI_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: PRIVATE,
      })),
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
