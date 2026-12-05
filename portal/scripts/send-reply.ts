#!/usr/bin/env node
/**
 * send-reply — send the Zaino AI team reply over the configured SMTP path.
 *
 * This is the marketing/outreach reply path: a short, personal answer to
 * someone who wrote to us, using the branded shell in
 * lib/email/templates/team-reply.html and the real transport in lib/email
 * (so SMTP login, TLS and the CID logo attachment are identical to every
 * other mail the product sends).
 *
 *   # preview the rendered HTML without sending
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/send-reply.ts --to a@b.com --name "Sami" --body body.txt --html
 *
 *   # send one
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/send-reply.ts --to a@b.com --name "Sami" \
 *        --subject "Re: your note to Zaino AI" --body body.txt
 *
 * --body takes a file of plain-text paragraphs (blank line between them) or
 * a string with `\n\n`. It is HTML-escaped and turned into <p>s, so a writer
 * never has to hand-write markup or worry about an & breaking the send.
 *
 * Sender identity is env-driven (MAIL_FROM, REPLY_TO) with sane defaults, so
 * the same script works for one person or the whole team without editing it.
 */

import './env.mjs'; // portal/.env, portal/.env.local
import './env-root.mjs'; // then the repo-root .env (compose's SMTP source)

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments } from '@/lib/email/layout';
import { sendEmail } from '@/lib/email';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

const TO = arg('to');
const NAME = arg('name') ?? 'there';
const SUBJECT = arg('subject') ?? 'Re: your note to Zaino AI';
const SENDER_NAME = arg('sender') ?? process.env.REPLY_SENDER_NAME ?? 'The Zaino AI team';
const SENDER_ROLE = arg('role') ?? process.env.REPLY_SENDER_ROLE ?? 'Zaino AI';
const REPLY_TO = process.env.REPLY_TO ?? 'team@zaino-ai.com';

if (!TO) {
  console.error('usage: send-reply.ts --to <address> [--name <name>] [--subject <s>] [--body <file|text>] [--html]');
  process.exit(2);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Turn plain text into <p> paragraphs; blank line separates paragraphs. */
function paragraphs(raw: string): string {
  return raw
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 16px 0;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`,
    )
    .join('\n');
}

/** The reply body: a file path, or inline text with \n\n breaks. */
function bodyText(): string {
  const src = arg('body');
  if (!src) return '';
  try {
    return readFileSync(src, 'utf8');
  } catch {
    return src.replace(/\\n/g, '\n');
  }
}

function render(): { html: string; text: string } {
  const raw = bodyText();
  const bodyHtml = paragraphs(raw);
  const template = readFileSync(
    join(process.cwd(), 'lib/email/templates/team-reply.html'),
    'utf8',
  );
  const html = template
    .replace(/\{\{RECIPIENT_NAME\}\}/g, escapeHtml(NAME))
    .replace(/\{\{REPLY_BODY\}\}/g, bodyHtml)
    .replace(/\{\{SENDER_NAME\}\}/g, escapeHtml(SENDER_NAME))
    .replace(/\{\{SENDER_ROLE\}\}/g, escapeHtml(SENDER_ROLE));

  const left = html.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`unresolved placeholders: ${[...new Set(left)].join(', ')}`);

  const text = `Hi ${NAME},\n\n${raw.trim()}\n\n— ${SENDER_NAME}\n${SENDER_ROLE}, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`;
  return { html, text };
}

async function main(): Promise<void> {
  const { html, text } = render();

  if (flag('html')) {
    const out = join('/tmp', `zaino-reply-${Date.now()}.html`);
    writeFileSync(out, html, 'utf8');
    console.log(`wrote ${out} (${html.length} bytes, ${logoAttachments().length} attachment)`);
    return;
  }

  const result = await sendEmail({
    to: TO!,
    subject: SUBJECT,
    text,
    html,
    attachments: logoAttachments(),
    replyTo: REPLY_TO,
  });
  console.log(`sent → ${TO}  (id ${result.id ?? 'n/a'})`);
}

await main();
