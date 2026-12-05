/**
 * mailkit — the MIME + IMAP plumbing shared by the draft scripts.
 *
 * Extracted because two scripts now write drafts (save-draft.ts for a single
 * message, save-infra-drafts.ts for a batch), and the header encoder in
 * particular is fiddly enough that a second copy would drift: RFC 2047 says
 * whitespace between adjacent encoded-words is DROPPED on decode, so spaces
 * must live inside a word.
 */

import tls from 'node:tls';
import { randomUUID } from 'node:crypto';

export interface LogoPart {
  content: string; // base64
  contentId?: string;
}

/**
 * RFC 2047 UTF-8 header, as a sequence of self-contained encoded-words.
 *
 * Each chunk is ≤54 UTF-8 bytes so its base64 word stays under the 75-char
 * line limit. Spaces are INSIDE the chunks, never between them, because a
 * decoder glues adjacent words without inserting a space.
 */
export function encodeHeader(v: string): string {
  if (/^[\x20-\x7E]*$/.test(v)) return v;

  const chunks: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of v) {
    const b = Buffer.byteLength(ch, 'utf8');
    if (bytes + b > 54 && cur) { chunks.push(cur); cur = ''; bytes = 0; }
    cur += ch;
    bytes += b;
  }
  if (cur) chunks.push(cur);
  return chunks
    .map((c) => '=?UTF-8?B?' + Buffer.from(c, 'utf8').toString('base64') + '?=')
    .join('\r\n ');
}

const b64 = (data: Buffer) => data.toString('base64').replace(/(.{76})/g, '$1\r\n');

export interface MessageParts {
  fromName: string;
  fromAddress: string;
  to: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  logo?: LogoPart | null;
}

/** Build a complete multipart/related message, marked as an unsent draft. */
export function buildMime(m: MessageParts): string {
  const boundary = `=_zaino_${randomUUID().replace(/-/g, '')}`;

  const head = [
    `From: ${encodeHeader(m.fromName)} <${m.fromAddress}>`,
    `To: ${m.to}`,
    `Reply-To: ${m.replyTo}`,
    `Subject: ${encodeHeader(m.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@zaino-ai.com>`,
    `MIME-Version: 1.0`,
    `X-Unsent: 1`,
    `Content-Type: multipart/related; boundary="${boundary}"`,
  ].join('\r\n');

  const body: string[] = [];
  body.push(`--${boundary}`);
  body.push(`Content-Type: multipart/alternative; boundary="${boundary}_alt"`);
  body.push('');
  body.push(`--${boundary}_alt`);
  body.push('Content-Type: text/plain; charset=UTF-8');
  body.push('Content-Transfer-Encoding: base64');
  body.push('');
  body.push(b64(Buffer.from(m.text, 'utf8')));
  body.push(`--${boundary}_alt`);
  body.push('Content-Type: text/html; charset=UTF-8');
  body.push('Content-Transfer-Encoding: base64');
  body.push('');
  body.push(b64(Buffer.from(m.html, 'utf8')));
  body.push(`--${boundary}_alt--`);
  if (m.logo) {
    body.push(`--${boundary}`);
    body.push('Content-Type: image/png; name="zaino-logo.png"');
    body.push(`Content-ID: <${m.logo.contentId ?? 'zaino-logo'}>`);
    body.push('Content-Transfer-Encoding: base64');
    body.push('Content-Disposition: inline; filename="zaino-logo.png"');
    body.push('');
    body.push(b64(Buffer.from(m.logo.content, 'base64')));
  }
  body.push(`--${boundary}--`);
  body.push('');

  return head + '\r\n\r\n' + body.join('\r\n');
}

/**
 * IMAP APPEND over implicit TLS, line-based.
 *
 * Every server answer is an untagged `*` line, a `+` continuation, or the
 * tagged result `aN OK|NO|BAD`. We wait for the exact tag we sent, which is
 * what makes a refusal an error rather than a silent success.
 */
export function imapAppend(opts: {
  host: string;
  user: string;
  pass: string;
  folder: string;
  raw: string;
  flags?: string;
}): Promise<void> {
  const { host, user, pass, folder, raw } = opts;
  const flags = opts.flags ?? '\\Draft';

  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port: 993, servername: host });
    let buf = '';
    let phase: 'greet' | 'login' | 'append' | 'literal' | 'done' = 'greet';
    let n = 0;
    let appendTag = '';

    sock.setTimeout(60_000, () => { sock.destroy(); reject(new Error('IMAP timeout')); });
    sock.on('error', (e) => reject(e));

    const write = (s: string) => sock.write(s + '\r\n');

    const handle = () => {
      let idx: number;
      while ((idx = buf.indexOf('\r\n')) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);

        if (phase === 'greet' && /^\* OK/i.test(line)) {
          phase = 'login';
          write(`a${++n} LOGIN ${user} "${pass}"`);
          continue;
        }
        if (phase === 'login' && line.startsWith(`a${n} `)) {
          if (!new RegExp(`^a${n} OK`, 'i').test(line)) return reject(new Error(`IMAP LOGIN refusé: ${line}`));
          phase = 'append';
          appendTag = `a${++n}`;
          const bytes = Buffer.byteLength(raw, 'utf8');
          sock.write(`${appendTag} APPEND "${folder}" (${flags}) {${bytes}}\r\n`);
          continue;
        }
        if (phase === 'append' && line.startsWith('+')) {
          phase = 'literal';
          sock.write(raw);
          sock.write('\r\n');
          continue;
        }
        if (phase === 'literal' && line.startsWith(`${appendTag} `)) {
          phase = 'done';
          sock.end();
          if (new RegExp(`^${appendTag} OK`, 'i').test(line)) return resolve();
          return reject(new Error(`IMAP APPEND refusé: ${line}`));
        }
      }
    };

    sock.on('data', (c) => { buf += c.toString('utf8'); handle(); });
  });
}

/** SMTP connection settings from the environment, with the team defaults. */
export function mailConfig() {
  return {
    host: process.env.SMTP_HOST ?? 'mail.privateemail.com',
    user: process.env.SMTP_USER ?? 'team@zaino-ai.com',
    pass: (process.env.SMTP_PASS ?? '').replace(/\s+/g, ''),
  };
}
