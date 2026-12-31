/**
 * The marketing header's navigation — the single source for the menus.
 *
 * WHY A MODULE. The desktop menu, the mobile sheet and (later) the footer all
 * need the same groups, and the two copies that existed before had already
 * drifted. This is also where the "every href resolves" rule is enforceable:
 * `tests/nav-routes.test.ts` walks this file and asserts each link maps to a
 * page on disk, so a menu entry can never point at a 404 the way the old
 * footer's `href="#"` rows did.
 *
 * THE SHAPE, borrowed from the reference header (Google Antigravity):
 *
 *   - a short top-level row of BROAD sections, each a trigger;
 *   - hover opens a wide panel BELOW the bar, aligned to the header, not a
 *     narrow dropdown attached to the word — the panel is a page-sized
 *     surface that groups many links;
 *   - one column can carry a short pitch beside its links, so the panel sells
 *     while it lists;
 *   - the primary action stays a single button at the far right.
 *
 * THE IA, from Zaino's actual routes:
 *
 *   Product    the things you install and run, then what they cost
 *              (desktop app, CLI, VS Code extension, pricing, models,
 *              playground)
 *   Resources  how to use it                      (docs, connect, changelog)
 *   Company    who to talk to                     (contact, status, faq)
 *
 * The order inside Product is deliberate: the installable products come
 * first — they are what a visitor came for — and the gateway service
 * (pricing, models, playground) follows. The CLI and the extension live
 * here, not in Resources: they are products, not reading material.
 *
 * Legal (privacy, terms, refund) is deliberately NOT in the header: nobody
 * navigates to Terms from a header, and it would push the row to five triggers
 * for three links that belong in the footer's plinth.
 */

export interface NavLink {
  label: string;
  /**
   * The dictionary key for `label`. Present on every entry whose label is
   * prose; absent on a brand word ("Pro") that is not translated. The navbar
   * renders `t(key) ?? label`, so a missing key degrades to English rather
   * than to a raw identifier.
   */
  key?: string;
  href: string;
  /** One line under the label, in the panel only. */
  hint?: string;
  /** The dictionary key for `hint`. */
  hintKey?: string;
  /** True when the link leaves this site (opens a chat or a mail client). */
  external?: boolean;
}

export interface NavGroup {
  /** The trigger word. */
  label: string;
  /** The dictionary key for `label`. */
  key?: string;
  /**
   * A short line shown beside the links in the panel — the one-sentence answer
   * to "what is this section". Omitted on groups where a pitch would be noise.
   */
  blurb?: string;
  /** The dictionary key for `blurb`. */
  blurbKey?: string;
  links: NavLink[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Product",
    key: "navmkt.group.product",
    blurb: "One key, one monthly prompt allowance, every model Zaino serves.",
    blurbKey: "mkt.nav.blurb.product",
    links: [
      {
        label: "Desktop app",
        key: "navmkt.link.desktop",
        href: "https://agent.zaino-ai.com",
        hint: "The Zaino agent on your desktop — chat, files and commands, signed in once.",
        hintKey: "mkt.nav.hint.desktop",
        external: true,
      },
      {
        label: "Zaino CLI",
        key: "navmkt.link.cli",
        href: "/cli",
        hint: "The agent in your terminal — every mode, flag and command.",
        hintKey: "mkt.nav.hint.cli",
      },
      {
        label: "CLI & VS Code extension",
        key: "navmkt.link.download",
        href: "/download",
        hint: "Install for the terminal and the editor.",
        hintKey: "mkt.nav.hint.download",
      },
      {
        label: "Pricing",
        key: "navmkt.link.pricing",
        href: "/pricing",
        hint: "Three plans, priced in dinars. Free plan, no card.",
        hintKey: "mkt.nav.hint.pricing",
      },
      {
        label: "Models",
        key: "navmkt.link.models",
        href: "/models",
        hint: "Fast, Smart, Frontier and Fable — what each tier unlocks.",
        hintKey: "mkt.nav.hint.models",
      },
      {
        label: "Playground",
        key: "navmkt.link.playground",
        href: "/playground",
        hint: "Try a prompt against your own key, with the real meter.",
        hintKey: "mkt.nav.hint.playground",
      },
    ],
  },
  {
    label: "Resources",
    key: "navmkt.group.resources",
    blurb: "Everything you need to wire Zaino into what you already use.",
    blurbKey: "mkt.nav.blurb.resources",
    links: [
      {
        label: "Docs",
        key: "navmkt.link.docs",
        href: "/docs",
        hint: "The API, the wire formats and a first request.",
        hintKey: "mkt.nav.hint.docs",
      },
      {
        label: "Connect your tool",
        key: "navmkt.link.connect",
        href: "/connect",
        hint: "Point an existing SDK at Zaino in one line.",
        hintKey: "mkt.nav.hint.connect",
      },
      {
        label: "Changelog",
        key: "navmkt.link.changelog",
        href: "/changelog",
        hint: "What shipped, and when.",
        hintKey: "mkt.nav.hint.changelog",
      },
    ],
  },
  {
    label: "Company",
    key: "navmkt.group.company",
    blurb: "A small team in Tunis. A message reaches someone who can change the product.",
    blurbKey: "mkt.nav.blurb.company",
    links: [
      {
        label: "About",
        key: "navmkt.link.about",
        href: "/about",
        hint: "Who runs Zaino, where we are, and our company status.",
        hintKey: "mkt.nav.hint.about",
      },
      {
        label: "Contact",
        key: "navmkt.link.contact",
        href: "/contact",
        hint: "Email, WhatsApp or phone — no ticket queue.",
        hintKey: "mkt.nav.hint.contact",
      },
      {
        label: "Status",
        key: "navmkt.link.status",
        href: "/status",
        hint: "Live health of the gateway and the portal.",
        hintKey: "mkt.nav.hint.status",
      },
      {
        label: "FAQ",
        key: "navmkt.link.faq",
        href: "/faq",
        hint: "Billing, prompts, models and privacy, answered.",
        hintKey: "mkt.nav.hint.faq",
      },
    ],
  },
];
