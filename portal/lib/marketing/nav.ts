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
 *   Product    what it is and what it costs      (pricing, models, playground)
 *   Resources  how to use it                      (docs, connect, download, changelog)
 *   Company    who to talk to                     (contact, status, faq)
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
  links: NavLink[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Product",
    key: "navmkt.group.product",
    blurb: "One key, one monthly prompt allowance, every model Zaino serves.",
    links: [
      {
        label: "Pricing",
        key: "navmkt.link.pricing",
        href: "/pricing",
        hint: "Three plans, priced in dinars. 3-day trial, no card.",
      },
      {
        label: "Models",
        key: "navmkt.link.models",
        href: "/models",
        hint: "Fast, Smart, Frontier and Fable — what each tier unlocks.",
      },
      {
        label: "Playground",
        key: "navmkt.link.playground",
        href: "/playground",
        hint: "Try a prompt against your own key, with the real meter.",
      },
      {
        label: "Docs",
        key: "navmkt.link.docs",
        href: "/docs",
        hint: "The API, the wire formats and a first request.",
      },
    ],
  },
  {
    label: "Resources",
    key: "navmkt.group.resources",
    blurb: "Everything you need to wire Zaino into what you already use.",
    links: [
      {
        label: "Connect your tool",
        key: "navmkt.link.connect",
        href: "/connect",
        hint: "Point an existing SDK at Zaino in one line.",
      },
      {
        label: "Zaino CLI",
        key: "navmkt.link.cli",
        href: "/cli",
        hint: "The agent in your terminal — every mode, flag and command.",
      },
      {
        label: "CLI & VS Code extension",
        key: "navmkt.link.download",
        href: "/download",
        hint: "Install for the terminal and the editor.",
      },
      {
        label: "Changelog",
        key: "navmkt.link.changelog",
        href: "/changelog",
        hint: "What shipped, and when.",
      },
    ],
  },
  {
    label: "Company",
    key: "navmkt.group.company",
    blurb: "A small team in Tunis. A message reaches someone who can change the product.",
    links: [
      {
        label: "About",
        key: "navmkt.link.about",
        href: "/about",
        hint: "Who runs Zaino, where we are, and our company status.",
      },
      {
        label: "Contact",
        key: "navmkt.link.contact",
        href: "/contact",
        hint: "Email, WhatsApp or phone — no ticket queue.",
      },
      {
        label: "Status",
        key: "navmkt.link.status",
        href: "/status",
        hint: "Live health of the gateway and the portal.",
      },
      {
        label: "FAQ",
        key: "navmkt.link.faq",
        href: "/faq",
        hint: "Billing, prompts, models and privacy, answered.",
      },
    ],
  },
];
