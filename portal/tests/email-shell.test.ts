/**
 * Email shell — the invariants that keep every outgoing mail on-brand and
 * replyable.
 *
 * These are cheap assertions over the one function nine call sites use
 * (wrapEmail) and the reply message shape. The regressions they prevent are
 * silent: a mail with a broken logo, the wrong contact address, or the wrong
 * dir attribute looks fine in a code diff and only fails in an inbox.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TEAM_EMAIL,
  LOGO_CID,
  logoAttachments,
  wrapEmail,
} from '@/lib/email/layout';
import type { EmailMessage } from '@/lib/email/types';

describe('email shell', () => {
  it('contacts the team mailbox, not an old address', () => {
    expect(TEAM_EMAIL).toBe('team@zaino-ai.com');
  });

  it('embeds the logo by CID, never a remote URL', () => {
    const html = wrapEmail('<p>hi</p>');
    expect(html).toContain(`cid:${LOGO_CID}`);
    // A remote src would render as a broken box wherever the portal is not
    // publicly reachable, which is the exact bug the CID attachment fixed.
    expect(html).not.toMatch(/<img[^>]+src="https?:/);
  });

  it('attaches a transparent PNG lockup that exists on disk', () => {
    const [logo] = logoAttachments();
    expect(logo).toBeTruthy();
    if (!logo) return;
    expect(logo.contentId).toBe(LOGO_CID);
    expect(logo.contentType).toBe('image/png');
    // Must actually exist; a missing file degrades silently to no logo.
    const bytes = readFileSync(join(process.cwd(), 'public/logo/zaino-lockup-white.png'));
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('shows the team address in the footer and links the site', () => {
    const html = wrapEmail('<p>hi</p>');
    expect(html).toContain(`mailto:${TEAM_EMAIL}`);
    expect(html).toContain('zaino-ai.com');
  });

  it('is always left-to-right', () => {
    // The product ships French and English only (2026-12-13), so the shell has
    // no RTL mode to flip into. A `dir="rtl"` here would be dead code that
    // reads as a supported locale.
    const html = wrapEmail('<p>x</p>');
    expect(html).toContain('dir="ltr"');
    expect(html).not.toContain('dir="rtl"');
  });

  it('supports a Reply-To on the message shape', () => {
    const msg: EmailMessage = {
      to: 'a@b.com',
      subject: 's',
      text: 't',
      replyTo: 'team@zaino-ai.com',
    };
    expect(msg.replyTo).toBe('team@zaino-ai.com');
  });
});
