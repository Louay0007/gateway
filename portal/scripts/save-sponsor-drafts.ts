#!/usr/bin/env node
/**
 * save-sponsor-drafts — un brouillon par organisation à qui on propose de
 * parrainer, dans Drafts.
 *
 * Sens inverse de save-infra-drafts : ici Zaino n'achète rien, il offre. Ce
 * qu'il apporte est un accès IA (clés, tokens, démo) ; ce qu'il demande est
 * une place dans un programme qui existe déjà — hackathon, journée
 * entreprise, salon, appel à projets.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-sponsor-drafts.ts --dry-run
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-sponsor-drafts.ts --only esprit
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-sponsor-drafts.ts            # tous
 *
 * Le script n'envoie JAMAIS : il écrit dans Drafts, avec X-Unsent: 1.
 *
 * Les cibles et le rendu vivent dans scripts/lib/sponsor-targets.ts, partagés
 * avec send-sponsor.ts — un envoi ne doit pas avoir sa propre copie de la
 * liste, ou les deux dérivent.
 *
 * CHAQUE ADRESSE A ÉTÉ LUE SUR UNE PAGE OFFICIELLE le 2026-12-05. Les
 * organisations joignables seulement par formulaire (UTICA, IACE, Orange Fab
 * via orangefab.tn/candidater, Station F, Bpifrance, Business France) ne sont
 * PAS dans cette liste : leur inventer une adresse serait exactement ce que
 * le §1 du handoff interdit.
 */

import './env.mjs';
import './env-root.mjs';

import { writeFileSync, mkdirSync } from 'node:fs';
import { logoAttachments } from '@/lib/email/layout';
import { buildMime, imapAppend, mailConfig } from './lib/mailkit';
import {
  SPONSOR_TARGETS,
  renderSponsorHtml,
  renderSponsorText,
} from './lib/sponsor-targets';

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};
const flag = (n: string): boolean => process.argv.includes(`--${n}`);

const DRY = flag('dry-run');
const ONLY = (arg('only') ?? '').toLowerCase();
const FROM_NAME = arg('from-name') ?? 'Louay Rjili — Zaino AI';

async function main(): Promise<void> {
  let targets = SPONSOR_TARGETS;
  if (ONLY) targets = targets.filter((t) => t.key.includes(ONLY) || t.org.toLowerCase().includes(ONLY));
  if (!targets.length) {
    console.error(`Aucune cible pour --only ${ONLY}`);
    process.exit(2);
  }

  const cfg = mailConfig();
  const logo = logoAttachments()[0] ?? null;

  if (DRY) {
    mkdirSync('/tmp/zaino-sponsors', { recursive: true });
    for (const t of targets) {
      const html = renderSponsorHtml(t);
      const f = `/tmp/zaino-sponsors/${t.key}.html`;
      writeFileSync(f, html, 'utf8');
      console.log(`✔ ${t.key.padEnd(15)} → ${t.to.padEnd(34)} ${html.length}o  [${f}]`);
    }
    console.log(`\n${targets.length} brouillon(s) rendu(s). Rien n'a été écrit dans la boîte.`);
    return;
  }

  for (const t of targets) {
    const raw = buildMime({
      fromName: FROM_NAME,
      fromAddress: cfg.user,
      to: t.to,
      replyTo: 'team@zaino-ai.com',
      subject: t.subject,
      html: renderSponsorHtml(t),
      text: renderSponsorText(t),
      logo,
    });
    await imapAppend({ host: cfg.host, user: cfg.user, pass: cfg.pass, folder: 'Drafts', raw });
    console.log(`✔ brouillon  ${t.key.padEnd(15)} → ${t.to}`);
  }
  console.log(`\n${targets.length} brouillon(s) dans Drafts. À relire, puis envoyer à la main.`);
}

await main();
