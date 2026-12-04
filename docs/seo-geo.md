# SEO & GEO — zaino-ai.com

Two audiences index this site: classic search (Google, Bing) and **answer
engines** (ChatGPT search, Perplexity, Claude, Google AI Overviews). GEO —
generative engine optimisation — is the second. Both read the same structured
data, so the work is mostly one surface described once, correctly.

## What is in place

| Surface | File | Notes |
|---|---|---|
| Root metadata (title template, OG, Twitter, robots, keywords) | `app/layout.tsx` | Brand suffix added **once** by `title.template`; pages must not spell out `\| Zaino AI`. |
| Organization + WebSite + SoftwareApplication (with offers) | `lib/seo/structured-data.ts` | Injected once in the root layout; prices derived from `POOL_PLANS`. |
| FAQPage | `lib/seo/json-ld.ts` + `app/(marketing)/faq` | Built from `lib/content/faq.ts`, the same array the UI renders. |
| ItemList of model tiers | `lib/seo/json-ld.ts` + `/models` | Prices are the strings the page shows. |
| BreadcrumbList | `/pricing`, `/models`, `/docs` | SERP shows `zaino-ai.com › Section`. |
| Canonical URL | every marketing page | `alternates.canonical`. |
| robots.txt | `app/robots.ts` | Names GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot, Applebot-Extended with the `*` rule set. Disallows `/chat`, auth and money routes. |
| sitemap.xml | `app/sitemap.ts` | 15 public URLs; private surfaces excluded. |
| Web manifest | `app/manifest.ts` | Name, theme, icons — installability + brand string. |
| Social share image | `app/opengraph-image.png`, `app/twitter-image.png` | 1200×630, served at the hashed metadata route. |

## Invariants (a test enforces each)

`tests/seo.test.ts` pins them so a refactor cannot quietly break indexing:

1. **One brand suffix.** A page title is its own name; the template appends
   `| Zaino AI`. `/` uses `title.absolute` because its name already ends with
   the brand.
2. **Bot files are public.** `/robots.txt`, `/sitemap.xml`,
   `/manifest.webmanifest`, `/opengraph-image*`, `/twitter-image*` pass through
   `proxy.ts`, so each must be in `PUBLIC_PAGES` or a crawler gets a 307 to
   `/sign-in`. This was a real bug: the manifest and OG image redirected until
   they were added.
3. **The schema graph is one entity each** (no duplicate Organization), every
   offer is priced, and no `aggregateRating` is invented.
4. **FAQ text is verbatim** into `acceptedAnswer` — answer engines quote it.

## Adding a page

1. Give it `export const metadata` with `title: "<Name>"` (no brand suffix) and
   `alternates: { canonical: "/path" }`.
2. Add it to `app/sitemap.ts` if it is public.
3. If it is private (behind a session), add it to `robots.ts` `PRIVATE` and set
   `robots: { index: false }` in its metadata.
4. If it has a question/answer shape an engine should quote, add a JSON-LD
   block via `lib/seo/json-ld.ts`.

## Verifying after a deploy

```bash
# titles: no doubled brand
curl -s https://zaino-ai.com/pricing | grep -o '<title>[^<]*'
# schema present
curl -s https://zaino-ai.com/ | grep -o '"@type":"[A-Za-z]*"' | sort -u
# bot files return 200, not 307
for p in /robots.txt /sitemap.xml /manifest.webmanifest /opengraph-image.png; do
  printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "https://zaino-ai.com$p"
done
```

External, one-time steps that no code can do:

- **Google Search Console** — add the `zaino-ai.com` property, submit
  `/sitemap.xml`, request indexing.
- **Bing Webmaster Tools** — same.
- **Rich Results Test / Schema validator** — confirm the graph parses.
- **OG preview** — a Slack/Twitter unfurl should show the share image.
