/**
 * Changelog entries — the ONE source for the page and the RSS feed.
 *
 * WHY DATA, NOT JSX. The entries used to live inside a `'use client'`
 * component with GSAP scroll animation, which meant an RSS reader — or any
 * server-side consumer — could not see them. A changelog nobody can
 * subscribe to is a page, not a record.
 *
 * The entries stay plain objects here; the component renders them and
 * app/changelog.xml/route.ts serialises the same array. Adding a release is
 * one object, and the feed updates itself.
 */

import { CHANGELOG_FR } from './entries.fr';

export interface DetailBlock {
  heading: string;
  body: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  description: string;
  details: DetailBlock[];
}

const entries: ChangelogEntry[] = [
  {
    version: 'v1.16.0',
    date: 'Dec 31, 2026',
    title: 'New Models Live — Sonnet 5.5, Opus 5.6, GPT 6.3 Astra and Fable 5.2',
    description:
      'The four Zaino aliases now run on new engines: Fast on Sonnet 5.5, Smart on Opus 5.6, Frontier on GPT 6.3 Astra and Fable on Fable 5.2. Same names, same prices, same keys — only the engines underneath changed.',
    details: [
      {
        heading: 'Fast runs Sonnet 5.5',
        body: 'Fast is now powered by Sonnet 5.5, the lightest of the four engines. It stays the high-volume tier for drafts, classification and bulk work, at the same $1.00 / $5.00 per Mtok. Request it with "model": "fast".',
      },
      {
        heading: 'Smart runs Opus 5.6',
        body: 'Smart is now powered by Opus 5.6, the everyday coding tier for agents, tool calling and support bots. Prices are unchanged at $3.00 / $15.00 per Mtok. Request it with "model": "smart".',
      },
      {
        heading: 'Frontier runs GPT 6.3 Astra',
        body: 'Frontier is now powered by GPT 6.3 Astra, the deepest-reasoning tier for long-running workloads and hard tasks. Prices are unchanged at $15.00 / $75.00 per Mtok. Request it with "model": "frontier".',
      },
      {
        heading: 'Fable runs Fable 5.2',
        body: 'Fable is now powered by Fable 5.2, the long-horizon agent tier for Max and Enterprise. Prices are unchanged at $15.00 / $75.00 per Mtok. Request it with "model": "fable".',
      },
      {
        heading: 'Nothing else changed',
        body: 'The aliases, prices, keys and 256,000-token context window are exactly as before. The gateway now talks to a new upstream directly, and all four wire formats — Anthropic Messages, OpenAI Chat Completions, OpenAI Responses and Gemini — work on every tier.',
      },
    ],
  },
  {
    version: 'v1.15.0',
    date: 'Dec 27, 2026',
    title: 'English and French Everywhere, Plus a Desktop App Page',
    description:
      'The language switch now covers every page of the portal, not just sign-in and Settings. There is also a page for the desktop app, and invoices appear the moment you activate a plan.',
    details: [
      {
        heading: 'English and French, everywhere',
        body: 'Chat, the dashboard, the admin console, pricing, models, docs, download, the CLI, FAQ, contact, status, the legal pages, sign-in, sign-up, device approval and the error pages all switch language now. Nothing is left English only.',
      },
      {
        heading: 'A desktop app page',
        body: 'agent.zaino-ai.com now has /desktop and /desktop/download: one Docker command runs the app on macOS, Windows or Linux, no installer. It opens in your browser and uses the API key you already have.',
      },
      {
        heading: 'Invoices appear as soon as you activate',
        body: 'The billing page refreshes its invoice list the moment you apply an activation code, instead of showing the old list until you reload. A returning customer also keeps the receipts from an account they deleted.',
      },
      {
        heading: 'The free limit, as written',
        body: 'Regenerating an answer now counts as one of your 30 free messages a day, and a free account can no longer mint an API key from a phone sign-in. The limit on the page is the limit you get.',
      },
      {
        heading: 'Coming back after deleting your account',
        body: 'Signing in again starts a fresh organization instead of landing on dead pages. A suspended account can no longer delete itself to lift the suspension, and a trial code cannot be redeemed twice by deleting and returning.',
      },
      {
        heading: 'Uploads work on every host',
        body: 'The same upload limits now apply on cli.zaino-ai.com and agent.zaino-ai.com as on the main site, so a large attachment behaves the same whichever host you use.',
      },
    ],
  },
  {
    version: 'v1.14.0',
    date: 'Dec 24, 2026',
    title: 'One Free Plan, With No End Date',
    description:
      'The 3-day trial is gone. Every account without a paid plan is on the free plan: 30 chat messages a day, for as long as you like.',
    details: [
      {
        heading: 'What the free plan includes',
        body: 'Fast and Smart in the web chat, 30 messages a day, reset at midnight Tunis time. The counter moves as soon as you send. API keys come with a paid plan.',
      },
      {
        heading: 'A simpler free dashboard',
        body: 'Free accounts see their messages for today, billing and settings. API keys, usage and API docs open with a paid plan.',
      },
    ],
  },
  {
    version: 'v1.13.0',
    date: 'Dec 24, 2026',
    title: 'Clearer Limits, Faster Replies and a Cleaner Dashboard',
    description:
      'Chat and dashboard now show the allowance that applies to your plan. Replies start streaming sooner, and the signed-in pages have a simpler layout.',
    details: [
      {
        heading: 'Your limits, per plan',
        body: 'The free plan shows the chat messages left today. A trial shows its 50 prompts, shared by chat and API, and chat messages now count against them. Paid plans show unlimited chat and the API prompts left this month.',
      },
      {
        heading: 'Less waiting',
        body: 'Answers stream from the first word. When a request stalls, the gateway starts another attempt instead of leaving you to wait for an error.',
      },
      {
        heading: 'Redesigned dashboard and settings',
        body: 'Overview, usage, billing, keys and settings use one layout with even spacing, and each figure appears once. They also fit a phone screen better.',
      },
      {
        heading: 'About, legal notice and newsletter',
        body: 'New About and Legal Notice pages, and the newsletter form in the footer now works.',
      },
      {
        heading: 'VS Code extension 1.0.2',
        body: 'A new build is on the download page. It keeps its data in ~/.zaino.',
      },
    ],
  },
  {
    version: 'v1.12.0',
    date: 'Dec 23, 2026',
    title: 'Chat Fixes: Attachments, Retry and Mobile',
    description:
      'Files you attach now reach the model, a failed answer can be retried in one click, and chat works better on a phone.',
    details: [
      {
        heading: 'Attachments that arrive',
        body: 'Files up to 20 MB are accepted, large photos are resized before upload, and you can preview an image before sending. A file that fails now says why and blocks sending until you remove it.',
      },
      {
        heading: 'Regenerate and editing',
        body: 'A failed reply has a Regenerate button that asks the same question again. The cursor no longer jumps when you edit the middle of a message.',
      },
      {
        heading: 'Every kind of output',
        body: 'Generated pages and long answers display properly instead of showing raw markup or being cut short.',
      },
      {
        heading: 'Mobile and sidebar',
        body: 'Chat and dashboard adapt to narrow screens, and the sidebar collapses properly.',
      },
    ],
  },
  {
    version: 'v1.11.0',
    date: 'Dec 22, 2026',
    title: 'Plans Activate With a Code, Arranged Over WhatsApp',
    description:
      'Card checkout is gone. You arrange payment with us on WhatsApp and receive a single-use code that starts one month of Pro or Max.',
    details: [
      {
        heading: 'Activation codes',
        body: 'Paste the code on the Billing or Redeem page. It works once and runs for one month from the day you apply it. Only the account owner can apply it, with a confirmed email.',
      },
      {
        heading: 'Invoices by email',
        body: 'Each activation gets a numbered invoice, sent to you as a PDF and listed on the Billing page.',
      },
      {
        heading: 'A simpler Billing page',
        body: 'It shows your plan, its price, the start and end dates, the days left and your monthly allowance.',
      },
    ],
  },
  {
    version: 'v1.10.0',
    date: 'Dec 14, 2026',
    title: 'A Faster Gateway, Mobile Accounts and French',
    description:
      'The gateway underneath was replaced, answers start sooner, mobile apps can reach your chats, and the sign-in flow and main navigation are available in French.',
    details: [
      {
        heading: 'Answers without the pause',
        body: 'Long silent reasoning is off by default on every model, so replies come back directly. You can still ask for more thought with a reasoning effort setting.',
      },
      {
        heading: 'Your chats on mobile',
        body: 'Mobile clients using your key can reach conversations, projects, memories, scheduled prompts and attachments.',
      },
      {
        heading: 'Delete your account',
        body: 'A public page at /account/delete explains and starts account deletion, and mobile apps can delete the account directly.',
      },
      {
        heading: 'English and French',
        body: 'The language switch covers sign-in, the main navigation, plan cards and Settings. Some page text is still English only.',
      },
    ],
  },
  {
    version: 'v1.9.0',
    date: 'Dec 12, 2026',
    title: 'A Public API, Webhooks and Numbered Invoices',
    description:
      'Read your account from your own code with the v1 API, receive signed webhooks, and download numbered invoices.',
    details: [
      {
        heading: 'v1 API and webhooks',
        body: 'Check your models and usage programmatically, and get signed webhook calls about your account.',
      },
      {
        heading: 'Invoices you can verify',
        body: 'Invoices are numbered, carry a signed QR code and show the monthly period they cover.',
      },
    ],
  },
  {
    version: 'v1.8.0',
    date: 'Dec 11, 2026',
    title: 'A Free Tier, Unlimited Chat on Paid Plans, Prompts Meter the API',
    description:
      'Every account can now chat free — 30 messages a day, no card, on the Fast and Smart models. Paid plans make chat unlimited and keep the monthly prompt allowance for the API only, so spending your prompts in Claude Code no longer stops you chatting, and chatting all day no longer spends your API allowance.',
    details: [
      {
        heading: 'The free tier',
        body: 'A new account, or one whose plan has ended, can talk to Fast and Smart free — 30 messages a day, resetting at midnight Tunis time. The free tier has no API keys; a card unlocks them. Cancelling a paid plan now drops you to the free tier instead of locking you out, so a lapsed card does not cut off the chat.',
      },
      {
        heading: 'Unlimited chat on Pro, Max and Enterprise',
        body: 'On a paid plan the number of chat messages is no longer metered. The chat never pauses because you spent your API prompts, and the API allowance never shrinks because you had a long conversation. The footer in the chat now shows what is left of the API prompts — clearly labelled as API — instead of a single figure that stopped chat.',
      },
      {
        heading: 'Prompts measure the API, one message each',
        body: 'The monthly allowance on Pro (500) and Max (1,000) counts the prompts you send with an API key — from Claude Code, VS Code, or the SDKs. One message to the API is one prompt; tool calls, retries and replayed conversations do not add up. When the month is spent the API pauses until renewal, and chat keeps working.',
      },
      {
        heading: 'The free tier is on the pricing page, stated up front',
        body: 'A Free card and a comparison column sit above the three paid plans, and the FAQ answers the two questions this raises directly: what the free tier includes, and what "unlimited chat" means next to a fixed prompt allowance. The trial is unchanged — three days, 50 prompts, no card.',
      },
    ],
  },
  {
    version: 'v1.7.0',
    date: 'Dec 10, 2026',
    title: 'A New Marketing Site — Mega-Menu, On-Page Assistant, New Pricing',
    description:
      'The public site was rebuilt around the question a visitor actually arrives with. The header now opens a full menu instead of hiding eleven pages in the footer, and a floating assistant answers questions about plans, models and pricing without leaving the page. The pricing page leads with the price instead of a paragraph.',
    details: [
      {
        heading: 'A header that shows the whole product',
        body: 'Three grouped menus — Product, Resources and Company — open a full-width panel below the bar, each with a one-line statement of what that section is beside the links it holds. Pricing, Models, Playground, Docs, Connect, the CLI and extension, Changelog, Contact, Status and FAQ all live there now. Every link is checked against the page tree in CI, so a menu entry cannot point at a page that does not exist.',
      },
      {
        heading: 'The Zaino assistant, on every marketing page',
        body: 'A small mascot sits at the corner of the brochure and answers questions about the plans, the prompt allowance, the models and how to get started. It is grounded in the published catalogue — it cannot quote a price the pricing page does not hold — and it stays firmly within Zaino. When a question needs a person, it hands you to the team on WhatsApp. It appears only on the public site, never inside the app or on checkout.',
      },
      {
        heading: 'Pricing that reads like an invoice',
        body: 'The price is now in the first viewport: Pro, Max and Enterprise sit as a single quiet row above the fold, each figure derived from the same catalogue the cards below use. Every section shares one content width, the plan cards lift off the page instead of being drawn as outlines, and the paragraph that had been printed twice on one screen is gone.',
      },
      {
        heading: 'The tier labels name the plans we actually sell',
        body: 'The model cards on /models had been labelling tiers with the five-plan ladder retired in November — "Solo · Starter", "Pro · Team · Business" — and the pills truncated at four across. They now read from the live three-plan ladder: Pro, Max, and Enterprise by contract.',
      },
    ],
  },
  {
    version: 'v1.6.0',
    date: 'Dec 9, 2026',
    title: 'Three Plans Priced in Prompts, and a Card-Only Checkout',
    description:
      'The ladder is now three plans — Pro at 40 DT for 500 prompts, Max at 70 DT for 1,000, and Enterprise by contract — and a prompt is one message you send, whatever it does underneath. Checkout takes a card and issues the key within a minute; a transfer is arranged over WhatsApp. Every existing subscription was grandfathered onto the terms it bought.',
    details: [
      {
        heading: 'One message, one prompt',
        body: 'A tool call, a retried request and a replayed conversation all cost nothing extra, so the number on the plan card is the number of messages you can actually send. Tokens are still metered and shown on the dashboard — you can see what the month costs — but they never withhold a model. Only successful inference counts; a failed request never spends a prompt.',
      },
      {
        heading: 'Pro and Max differ by one thing: Fable',
        body: 'Pro reaches Fast, Smart and Frontier on 500 prompts and five keys. Max adds Fable — the long-horizon agent tier — on 1,000 prompts and ten keys. Neither is a throttled variant and neither has a smaller context window: every model a plan unlocks is served at full capability.',
      },
      {
        heading: 'Card at checkout, transfer over WhatsApp',
        body: 'Pay by card and your key is issued automatically. If a card that works abroad is not an option, message us and we will take a transfer instead. Either way the plan changes the moment it is approved, with no lock-in and no surprise mid-month charge.',
      },
    ],
  },
  {
    version: 'v1.5.0',
    date: 'Dec 10, 2026',
    title: 'Chat That Shows Its Work — Search, Reasoning and Ratings',
    description:
      'The chat surface got a rebuilt conversation rail, live web search that reports what it actually read, collapsible reasoning, and a way to rate an answer. Underneath, the thinking indicator stopped looking like a stalled progress bar.',
    details: [
      {
        heading: 'Search that says what it found',
        body: 'Turning on search returns the pages the model actually consulted, not a fixed count. Deep search reads the pages rather than their summaries, and both settings are per conversation. Sources are listed above the answer, numbered, and survive a reload.',
      },
      {
        heading: 'Reasoning you can open, ratings you can leave',
        body: 'A model that deliberates now streams that thinking into a panel that opens while it works and folds when the answer starts — never mixed into the reply. Any finished answer can be rated with a thumbs up or down; the same thumb clears the rating, and an optional one-line note on a down-vote is the signal that is worth the most.',
      },
      {
        heading: 'A rail built for a long history',
        body: 'The sidebar is now a real navigation landmark: the open conversation is announced to a screen reader, groups collapse, conversations group by day, and every row keeps its menu reachable by keyboard and on touch. Projects sit above the chats they group.',
      },
      {
        heading: 'A thinking indicator that reads as working',
        body: 'The two placeholder bars under "Thinking" had animated a highlight that, at the wrong moment, looked like a progress bar frozen at 60%. They are now an even wash that gently pulses, and under reduced motion they sit still — no moving band, no dark blob stuck at one edge.',
      },
    ],
  },
  {
    version: 'v1.4.0',
    date: 'Dec 7, 2026',
    title: 'The Zaino CLI and the VS Code Extension',
    description:
      'Install Zaino in the terminal and the editor. The CLI speaks the same one-key model as the API, and the extension brings the aliases into VS Code so you can switch tiers without leaving a file.',
    details: [
      {
        heading: 'One key, every surface',
        body: 'The CLI and the extension authenticate with the same API key you mint in the dashboard, and spend the same prompt allowance. There is nothing extra to subscribe to and no second meter to reconcile.',
      },
      {
        heading: 'Install in a line',
        body: 'Installers and the extension are listed on the download page, mirrored on our own server so they stay reachable even when a third-party registry is slow.',
      },
    ],
  },
  {
    version: 'v1.3.0',
    date: 'Oct 26, 2026',
    title: 'Halloween Edition — 30% Off Every Plan Until 1 November',
    description:
      'The whole product is wearing a costume for Halloween week. Landing page, navigation, pricing, docs, sign-in, dashboard and the checkout now share one spooky look — and every plan is 30% off until 1 November 2026 at 00:00 Tunisia time. Starter is 35 DT instead of 50 DT; Pro is 63 DT instead of 90 DT, applied automatically when you pay.',
    details: [
      {
        heading: 'One discount, applied everywhere',
        body: 'The Halloween promotion is a single code module, not a catalog rewrite: 30% off the list price while the window is open. Landing pricing, /pricing, the dashboard billing page, the paywall cards and the checkout all read the same discounted number, so no surface can advertise a price another one will not charge. Annual billing keeps its usual 20% saving on top.',
      },
      {
        heading: 'Base prices corrected to 50 DT and 90 DT',
        body: 'Starter now lists at 50 DT and Pro at 90 DT — the numbers every marketing page had been promising — instead of the 59 DT / 307 DT the old catalog converted to. The correction is a forward-only database migration that moves the catalog itself, so entitlements, overage and reporting keep their meaning. The sale is then applied on top: 35 DT and 63 DT until 1 November.',
      },
      {
        heading: 'Charged once, then locked',
        body: 'The discount is applied at the moment the payment is created, which is the only place money moves. The amount charged and the USD cents stored as paid are both the sale price, so a later change never re-prices a sale that already happened.',
      },
      {
        heading: 'Whole-dinar transfers, in three languages',
        body: 'Prices are quoted in whole dinars beside the dollar charge: 50.000 / 90.000 TND normally, 35.000 / 63.000 TND during the sale. The checkout summary shows the saving with the crossed-out original, and the promotion line is translated for FR and EN. The window closes automatically at 00:00 Tunisia time on 1 November; list prices and the rest of the product are unaffected.',
      },
    ],
  },
  {
    version: 'v1.2.0',
    date: 'Oct 22, 2026',
    title: 'Pro Refocus — 1,000 Smart + 500 Frontier',
    description:
      'Pro is now the power plan: 1,000 Smart prompts and 500 Frontier prompts per period. Fast stays Starter-only, so each tier has a clear job.',
    details: [
      {
        heading: 'What changed',
        body: 'Pro moves from {fast, smart, frontier} to {smart, frontier} with {smart: 1000, frontier: 500} prompt limits. Starter is unchanged at {fast, smart}. Existing Pro keys lose `fast` on the next entitlement sync; dashboards, docs, pricing, FAQ and the plan comparison table all show the new shape.',
      },
      {
        heading: 'Why',
        body: 'Fast is the high-volume Starter tier. Bundling it into Pro blurred the tiers and let Pro spend dilute across three models. Pro now concentrates its allowance where it matters: balanced everyday work (Smart) and the hardest reasoning (Frontier).',
      },
    ],
  },
  {
    version: 'v1.1.5',
    date: 'Oct 22, 2026',
    title: 'Desktop client — in development',
    description:
      'A standalone Zaino AI Agent (macOS, Windows and Linux) is in development, built from its own repository (Louay0007/zaino-desktop). It is not downloadable yet: there are no installers on this server and no desktop release to fetch. The CLI and the VS Code extension are the shipped clients today.',
    details: [
      {
        heading: 'Not downloadable yet — corrected',
        body: 'This entry previously promised macOS .dmg, Windows .exe and Linux .deb/.rpm/AppImage artefacts mirrored under /downloads/v1.1.5, with in-app auto-updates. None of those files exist on the server (every URL 404s), so the promise is withdrawn until they ship. The download page lists only what is actually served.',
      },
      {
        heading: 'What to use today',
        body: 'The CLI (`npm install -g zaino-ai`, v4.0.1) and the VS Code extension (zaino-1.0.1.vsix) run the same agent core against the same Zaino plan. When the desktop build is published, this entry will be replaced with the real artefact list and the download page updated in the same commit.',
      },
    ],
  },
  {
    version: 'v1.1.0',
    date: 'Oct 21, 2026',
    title: 'New fleet — Fast, Smart and Frontier',
    description:
      'Zaino is back live on brand-new official infrastructure. The gateway serves three tiers behind our three aliases: Fast, Smart, and Frontier — back in the Pro plan. The dashboard, docs, and pricing now reflect the real rates.',
    details: [
      {
        heading: 'Fast',
        body: 'High-volume work at $1.00 / $5.00 per Mtok: drafts, classification, bulk transforms, chat and copilots. Available on Starter and Pro. Request it with "model": "fast".',
      },
      {
        heading: 'Smart',
        body: 'Everyday balanced tier at $3.00 / $15.00 per Mtok: agents, tool calling, support bots. Available on Starter and Pro. Request it with "model": "smart".',
      },
      {
        heading: 'Frontier returns',
        body: 'Mythos-class reasoning at $15.00 / $75.00 per Mtok for the hardest long-running workloads: deep reasoning, multi-step agents, hard tasks. Pro only, with 250 prompts per period. Request it with "model": "frontier". Frontier was held back during the migration and is now fully metered and billed.',
      },
      {
        heading: 'Token pricing, corrected everywhere',
        body: 'Every surface that still showed the old model names or rates has been updated in one pass: the customer docs (/docs models), the pricing preview, the dashboard billing table, the prompt meters, the download page, the FAQ, and the redeem page. No upstream name ever reaches the customer surface — only fast, smart, frontier.',
      },
      {
        heading: 'What changed under the hood',
        body: 'The gateway fleet moved to Zaino official infrastructure. The price table, catalog, and billing pipeline were all moved to haiku-5.5 / sonnet-5.5 / opus-5.5 in one release, and the Pro plan allowlist plus prompt limits were restored to include frontier.',
      },
    ],
  },
  {
    version: 'v1.0.1',
    date: 'Oct 17, 2026',
    title: 'Official Launch — Codex & Claude Code Integrations',
    description:
      'Zaino AI v1.0.1 marks our official public launch. Connect your existing AI coding workflows through native integrations with OpenAI Codex and Anthropic Claude Code.',
    details: [
      {
        heading: 'Codex Integration',
        body: "Connect OpenAI Codex directly to Zaino AI using our OpenAI-compatible API endpoint. Drop in your Zaino API key as a replacement for your OpenAI key — no code changes required. All Codex requests route through Zaino's licensed infrastructure with automatic spend tracking and per-request billing.",
      },
      {
        heading: 'Claude Code Integration',
        body: "Use Anthropic Claude Code with Zaino AI through our Anthropic-compatible API. Configure your ANTHROPIC_BASE_URL to point to Zaino's endpoint and authenticate with your Zaino API key. Full tool-use, extended thinking, and multi-turn conversation support included.",
      },
      {
        heading: 'Desktop Application',
        body: 'A cross-platform desktop app (macOS, Windows and Linux) was on the launch roadmap. It has not shipped: there are no installers to download, so the CLI and the VS Code extension are the clients available today. See the v1.1.5 entry for the current status.',
      },
      {
        heading: 'Unified Dashboard',
        body: 'Monitor all your AI coding tool usage from one place. Track requests, tokens, and costs across Codex, Claude Code, and any other compatible client. Set per-integration spend limits, view historical usage trends, and export billing reports.',
      },
      {
        heading: 'Request-Based Billing',
        body: 'Pay only for what you use with transparent per-request pricing. Set hard spend ceilings that automatically pause integrations when reached — no surprise bills. Real-time cost visibility in both the web dashboard and desktop app.',
      },
      {
        heading: 'Local payment, local invoicing',
        body: 'Pay in dinars with a Tunisian invoice, without needing an international credit card. The product has since moved to a card rail; the dinar price is still quoted on every plan.',
      },
    ],
  },
];

/** Newest first. The feed and the page both rely on this order. */
export const CHANGELOG = entries;

/** The changelog for a locale. English is the source; French mirrors it. */
export function changelogFor(locale: 'en' | 'fr'): ChangelogEntry[] {
  return locale === 'fr' ? CHANGELOG_FR : CHANGELOG;
}

