#!/usr/bin/env node
/**
 * save-draft — dépose un brouillon dans le dossier Drafts de la boîte.
 *
 * Le brouillon contient le HTML (logo en CID, déjà « prêt à envoyer ») et la
 * version texte. Vous l'ouvrez, le relisez, puis vous cliquez Envoyer :
 * ce script ne met jamais rien en file d'envoi.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-draft.ts --to contact@exemple.com \
 *        --subject "…" --template lib/email/templates/partner-felcloud.html \
 *        --from-name "Louay Rjili — Zaino AI"
 *
 * Options : --text <fichier> pour la partie texte (défaut : générée),
 * --folder <nom> pour un autre dossier que Drafts.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import tls from 'node:tls';
import { randomUUID } from 'node:crypto';
import { logoAttachments } from '@/lib/email/layout';

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};

const TO = arg('to');
const SUBJECT = arg('subject');
const TEMPLATE = arg('template');
const FROM_NAME = arg('from-name') ?? 'Louay Rjili — Zaino AI';
const TEXT_FILE = arg('text');
const FOLDER = arg('folder') ?? 'Drafts';

if (!TO || !SUBJECT || !TEMPLATE) {
  console.error('usage: save-draft.ts --to <addr> --subject <s> --template <path> [--from-name <n>] [--text <file>]');
  process.exit(2);
}

const USER = process.env.SMTP_USER ?? 'team@zaino-ai.com';
const PASS = (process.env.SMTP_PASS ?? '').replace(/\s+/g, '');
const HOST = process.env.SMTP_HOST ?? 'mail.privateemail.com';

/**
 * RFC 2047 UTF-8 header, encoded as a sequence of self-contained words.
 *
 * THE RULE THAT BITES: RFC 2047 says whitespace between two adjacent
 * encoded-words is IGNORED on decode. So encoding word-by-word and joining
 * with a space loses the space ("HébergerZainochez"). Spaces must live
 * *inside* an encoded-word.
 *
 * So we slice the whole string into character chunks small enough that each
 * base64 word stays ≤ 75 chars (54 bytes), including any space it contains.
 * Concatenating the decoded words with no separator reproduces the input
 * exactly; folding only adds CRLF+space which the decoder drops.
 */
function encodeHeader(v: string): string {
  if (/^[\x20-\x7E]*$/.test(v)) return v;

  const chunks: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of v) {
    const b = Buffer.byteLength(ch, 'utf8');
    if (bytes + b > 54 && cur) { chunks.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  if (cur) chunks.push(cur);
  return chunks
    .map((c) => '=?UTF-8?B?' + Buffer.from(c, 'utf8').toString('base64') + '?=')
    .join('\r\n ');
}

const b64 = (data: Buffer) => data.toString('base64').replace(/(.{76})/g, '$1\r\n');

function buildMime(html: string, text: string): string {
  const boundary = `=_zaino_${randomUUID().replace(/-/g, '')}`;
  const logo = logoAttachments()[0];

  const head = [
    `From: ${encodeHeader(FROM_NAME)} <${USER}>`,
    `To: ${TO}`,
    `Reply-To: team@zaino-ai.com`,
    `Subject: ${encodeHeader(SUBJECT!)}`,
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
  body.push(b64(Buffer.from(text, 'utf8')));
  body.push(`--${boundary}_alt`);
  body.push('Content-Type: text/html; charset=UTF-8');
  body.push('Content-Transfer-Encoding: base64');
  body.push('');
  body.push(b64(Buffer.from(html, 'utf8')));
  body.push(`--${boundary}_alt--`);
  if (logo) {
    body.push(`--${boundary}`);
    body.push('Content-Type: image/png; name="zaino-logo.png"');
    body.push(`Content-ID: <${logo.contentId ?? 'zaino-logo'}>`);
    body.push('Content-Transfer-Encoding: base64');
    body.push('Content-Disposition: inline; filename="zaino-logo.png"');
    body.push('');
    body.push(b64(Buffer.from(logo.content, 'base64')));
  }
  body.push(`--${boundary}--`);
  body.push('');

  return head + '\r\n\r\n' + body.join('\r\n');
}

/**
 * IMAP APPEND over implicit TLS. Response handling is line-based: every
 * server answer is either an untagged `*` line, a `+` continuation, or the
 * tagged result `aN OK|NO|BAD`. We wait for the exact tag we sent.
 */
function imapAppend(folder: string, raw: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host: HOST, port: 993, servername: HOST });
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
          write(`a${++n} LOGIN ${USER} "${PASS}"`);
          continue;
        }
        if (phase === 'login' && line.startsWith(`a${n} `)) {
          if (!new RegExp(`^a${n} OK`, 'i').test(line)) return reject(new Error(`IMAP LOGIN refusé: ${line}`));
          phase = 'append';
          appendTag = `a${++n}`;
          const bytes = Buffer.byteLength(raw, 'utf8');
          sock.write(`${appendTag} APPEND "${folder}" (\\Draft) {${bytes}}\r\n`);
          continue;
        }
        if (phase === 'append' && (line.startsWith('+') || /^\+\s*$/.test(line))) {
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
        // ignore untagged lines (* ...) otherwise
      }
    };

    sock.on('data', (c) => { buf += c.toString('utf8'); handle(); });
  });
}

function buildText(): string {
  if (TEXT_FILE) return readFileSync(TEXT_FILE, 'utf8');
  return (
    `Bonjour M. Benyaiche,\n\n` +
    `Je suis Louay Rjili, fondateur de Zaino AI (Tunis). Je vous propose deux choses simples, qui se répondent : je déploie Zaino dans votre datacenter, et en échange je vous ouvre une ligne d'IA à ma charge.\n\n` +
    `C'est un échange service à service, pas de la revente : vous êtes mon hébergeur, je suis votre fournisseur d'IA. Aucune marque blanche, aucun client à vous céder.\n\n` +
    `L'échange :\n` +
    `1. Je déploie chez vous. La passerelle Zaino tourne dans votre cloud de Carthage — vos VMs, votre réseau, vos sauvegardes — et je paie l'hébergement en dinars, sur votre facture.\n` +
    `2. Vous consommez l'IA, je la paie. Je vous ouvre un accès à Zaino — les quatre modèles derrière une seule API — avec une enveloppe mensuelle de tokens à ma charge, pour vos équipes : support, commercial, dev, automatisation interne.\n` +
    `3. On cale le reste ensemble. Mensualité d'hébergement, enveloppe de tokens, durée — tout tient dans un contrat simple, et vous décidez si le pilotage se fait chez vous ou chez moi.\n\n` +
    `Pourquoi ça a du sens : votre argument, c'est que les données ne sortent pas du pays (« Private cloud, under Tunisian law »). Hébergée chez vous, l'IA de Zaino devient exactement ça — une IA tunisienne, sur des machines tunisiennes, facturée en dinars.\n\n` +
    `Si cela vous intéresse, nous pouvons en parler : je vous envoie une courte proposition d'hébergement (VM, stockage, réseau) et l'enveloppe de tokens que je mets en face, et vous me dites ce qui tient chez vous.\n\n` +
    `Bien à vous,\nLouay Rjili\nFondateur, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`
  );
}

async function main(): Promise<void> {
  const html = readFileSync(join(process.cwd(), TEMPLATE!), 'utf8');
  const text = buildText();
  await imapAppend(FOLDER, buildMime(html, text));
  console.log(`Brouillon déposé dans « ${FOLDER} » → ${TO}`);
  console.log(`  objet   : ${SUBJECT}`);
  console.log(`  gabarit : ${basename(TEMPLATE!)} (${html.length} octets)`);
}

await main();
