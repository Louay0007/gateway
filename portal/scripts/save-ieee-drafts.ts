#!/usr/bin/env node
/**
 * save-ieee-drafts — un brouillon par IEEE Student Branch, dans Drafts.
 *
 * Lit scripts/ieee-branches.json (extrait du tableau des présidents de
 * branches, 51 lignes) et rend lib/email/templates/ieee-branch.html pour
 * chacun. La seule chose qui change d'un mail à l'autre est la salutation et
 * le nom du Student Branch — le reste est la proposition de partenariat.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-ieee-drafts.ts --dry-run
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-ieee-drafts.ts --only esprit
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-ieee-drafts.ts
 *
 * Le script n'envoie JAMAIS : il écrit dans Drafts, avec X-Unsent: 1.
 *
 * Le contenu et les termes vivent dans scripts/lib/ieee-targets.ts, partagés
 * avec send-ieee.ts — un envoi ne doit pas avoir sa propre copie du message.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments } from '@/lib/email/layout';
import { buildMime, imapAppend, mailConfig } from './lib/mailkit';
import { ieeeSubject, renderIeeeHtml, renderIeeeText, type Branch } from './lib/ieee-targets';

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};
const flag = (n: string): boolean => process.argv.includes(`--${n}`);

const DRY = flag('dry-run');
const ONLY = (arg('only') ?? '').toLowerCase();
const FROM_NAME = arg('from-name') ?? 'Louay Rjili — Zaino AI';

const DATA = join(process.cwd(), 'scripts/ieee-branches.json');

async function main(): Promise<void> {
  const all = JSON.parse(readFileSync(DATA, 'utf8')) as Branch[];
  let targets = all;
  if (ONLY) targets = targets.filter((b) => b.branch.toLowerCase().includes(ONLY) || b.to.toLowerCase().includes(ONLY));
  if (!targets.length) {
    console.error(`Aucune branche pour --only ${ONLY}`);
    process.exit(2);
  }

  const cfg = mailConfig();
  const logo = logoAttachments()[0] ?? null;

  if (DRY) {
    mkdirSync('/tmp/zaino-ieee', { recursive: true });
    for (const b of targets) {
      const html = renderIeeeHtml(b);
      const slug = b.to.replace(/[^a-z0-9]+/gi, '-');
      writeFileSync(`/tmp/zaino-ieee/${slug}.html`, html, 'utf8');
      console.log(`✔ ${b.branch.slice(0, 46).padEnd(46)} → ${b.to.padEnd(36)} ${html.length}o`);
    }
    console.log(`\n${targets.length} brouillon(s) rendu(s) dans /tmp/zaino-ieee/. Rien n'a été écrit dans la boîte.`);
    return;
  }

  for (const b of targets) {
    const raw = buildMime({
      fromName: FROM_NAME,
      fromAddress: cfg.user,
      to: b.to,
      replyTo: 'team@zaino-ai.com',
      subject: ieeeSubject(b),
      html: renderIeeeHtml(b),
      text: renderIeeeText(b),
      logo,
    });
    await imapAppend({ host: cfg.host, user: cfg.user, pass: cfg.pass, folder: 'Drafts', raw });
    console.log(`✔ brouillon  ${b.branch.slice(0, 44).padEnd(44)} → ${b.to}`);
  }
  console.log(`\n${targets.length} brouillon(s) dans Drafts. À relire, puis envoyer à la main.`);
}

await main();
