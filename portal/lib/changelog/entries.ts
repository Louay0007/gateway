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

interface DetailBlock {
  heading: string;
  body: string;
}

interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  description: string;
  details: DetailBlock[];
}

const entries: ChangelogEntry[] = [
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
        body: 'Pro reaches Fast, Smart and Frontier with embeddings and rerank on 500 prompts and five keys. Max adds Fable — the long-horizon agent tier — on 1,000 prompts and ten keys. Neither is a throttled variant and neither has a smaller context window: every model a plan unlocks is served at full capability.',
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
      'The whole product is wearing a costume for Halloween week. Landing page, navigation, pricing, docs, sign-in, dashboard and the D17 checkout now share one spooky look — and every plan is 30% off until 1 November 2026 at 00:00 Tunisia time. Starter is 35 DT instead of 50 DT; Pro is 63 DT instead of 90 DT, applied automatically when you pay.',
    details: [
      {
        heading: 'One discount, applied everywhere',
        body: 'The Halloween promotion is a single code module, not a catalog rewrite: 30% off the list price while the window is open. Landing pricing, /pricing, the dashboard billing page, the paywall cards and the D17 checkout all read the same discounted number, so no surface can advertise a price another one will not charge. Annual billing keeps its usual 20% saving on top.',
      },
      {
        heading: 'Base prices corrected to 50 DT and 90 DT',
        body: 'Starter now lists at 50 DT and Pro at 90 DT — the numbers every marketing page had been promising — instead of the 59 DT / 307 DT the old catalog converted to. The correction is a forward-only database migration that moves the catalog itself, so entitlements, overage and reporting keep their meaning. The sale is then applied on top: 35 DT and 63 DT until 1 November.',
      },
      {
        heading: 'Charged once, then locked',
        body: 'The discount is applied at the moment the D17 payment row is created, which is the only place money moves. The amount the customer is asked to transfer and the USD cents stored as paid are both the sale price, and approving the proof later never re-prices the sale — even if the window has closed by then.',
      },
      {
        heading: 'Whole-dinar transfers, in three languages',
        body: 'D17 transfers are collected in whole dinars: 50.000 / 90.000 TND normally, 35.000 / 63.000 TND during the sale. The checkout summary shows the saving with the crossed-out original, and the promotion line is translated for FR, AR and EN. The window closes automatically at 00:00 Tunisia time on 1 November; list prices and the rest of the product are unaffected.',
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
    title: 'Standalone Desktop Beta — macOS, Windows & Linux',
    description:
      'The Zaino AI Agent ships as its own standalone desktop client for the first time: native installers for macOS (Apple Silicon + Intel), Windows (x64 + ARM64) and Linux (AppImage, .deb, .rpm on x86_64 + ARM64), with in-app auto-updates from our official GitHub releases. Download it directly from our server on the download page — no account needed.',
    details: [
      {
        heading: 'Standalone client, own releases',
        body: 'The desktop app is now built and published from its own repository (Louay0007/zaino-desktop) instead of riding upstream builds. Every installer bundles its matching sidecar CLI, so the engine and the window always agree. Installers are mirrored on our server under /downloads/v1.1.5 and stay available even if GitHub is slow.',
      },
      {
        heading: 'Every platform, both architectures',
        body: 'macOS ships Apple Silicon and Intel DMGs. Windows ships x64 and ARM64 installers with WebView2 embedded. Linux ships AppImage, .deb and .rpm for x86_64 and ARM64. System requirements on the download page now list both architectures per OS.',
      },
      {
        heading: 'In-app auto-updates',
        body: 'The Beta checks our GitHub release feed in the background and installs updates in place. You see the release notes the first time you open a new version — nothing to reinstall, ever.',
      },
      {
        heading: 'Sign in with Zaino',
        body: 'First launch opens your browser to approve the device — no key to copy. The key it receives lives in your OS keychain, never on disk. Only the models your plan allows appear in the picker: Fast and Smart on Starter, plus Frontier on Pro.',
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
    title: 'Official Launch — Codex & Claude Code Integrations, Desktop App',
    description:
      'Zaino AI v1.0.1 marks our official public launch. Connect your existing AI coding workflows through native integrations with OpenAI Codex and Anthropic Claude Code, and manage everything from our new cross-platform desktop application.',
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
        body: 'Our new cross-platform desktop app gives you a unified view of all your integrations, real-time usage analytics, API key management, and billing controls — all from a single window. Built with Electron for macOS, Windows, and Linux with native system tray integration and auto-updates.',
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
        heading: 'D17 Payment for Tunisia',
        body: 'First-class support for Tunisian D17 mobile payments. Top up your Zaino balance directly from your phone without needing an international credit card. Instant balance updates with SMS confirmation.',
      },
    ],
  },
];

/** Newest first. The feed and the page both rely on this order. */
export const CHANGELOG = entries;

export type { ChangelogEntry, DetailBlock };
