/**
 * Every link in the marketing header must resolve to a page on disk.
 *
 * WHY. The footer once linked Status, Careers, Blog and Pricing at "#", and an
 * earlier header row carried three flat links that were the only destinations
 * in the whole bar. A menu link to nowhere is worse than no link: it reads as a
 * company that stopped finishing things. `NAV_GROUPS` is now the single list,
 * so this asserts the whole surface at once.
 *
 * IT ALSO PINS THE IA. The groups are the product decision, not an
 * implementation detail — Product / Resources / Company, each a hover trigger
 * with a pitch column. If a refactor collapses them back into one flat row, the
 * thing the redesign was for is gone and this fails.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { NAV_GROUPS } from '@/lib/marketing/nav';

const PORTAL = join(__dirname, '..');

/** The route file a marketing href maps to, or null when it is not a page. */
function pageFile(href: string): string | null {
  if (!href.startsWith('/')) return null;
  const clean = href.split('#')[0]!.split('?')[0]!;
  if (clean === '/') return join(PORTAL, 'app/(marketing)/page.tsx');
  return join(PORTAL, 'app/(marketing)', clean.slice(1), 'page.tsx');
}

describe('marketing header — information architecture', () => {
  it('groups destinations into Product, Resources and Company', () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(['Product', 'Resources', 'Company']);
  });

  it('gives every group a blurb, so the panel can answer "what is this"', () => {
    for (const group of NAV_GROUPS) {
      expect(group.blurb?.length ?? 0).toBeGreaterThan(20);
    }
  });

  it('has enough links to justify a panel rather than a row', () => {
    const total = NAV_GROUPS.reduce((n, g) => n + g.links.length, 0);
    // A panel for three links is furniture; this replaces a three-link row.
    expect(total).toBeGreaterThanOrEqual(9);
  });
});

describe('marketing header — every link resolves', () => {
  const links = NAV_GROUPS.flatMap((g) => g.links.map((l) => ({ ...l, group: g.label })));

  for (const link of links) {
    it(`${link.group} → ${link.label} (${link.href}) has a page`, () => {
      if (link.external) {
        // The desktop app lives on its own subdomain, not a portal page.
        expect(link.href.startsWith('https://')).toBe(true);
        return;
      }
      const file = pageFile(link.href);
      expect(file, `not an internal page: ${link.href}`).not.toBeNull();
      expect(existsSync(file!), `missing page for ${link.href}`).toBe(true);
    });
  }

  it('never links to a placeholder', () => {
    for (const link of links) {
      expect(link.href).not.toBe('#');
      if (link.external) {
        expect(link.href.startsWith('https://')).toBe(true);
      } else {
        expect(link.href.startsWith('/')).toBe(true);
      }
    }
  });

  it('has no duplicate destination within a group', () => {
    for (const group of NAV_GROUPS) {
      const hrefs = group.links.map((l) => l.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });
});
