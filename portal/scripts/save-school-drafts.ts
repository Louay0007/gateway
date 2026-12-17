#!/usr/bin/env node
/**
 * save-school-drafts — one draft per school / training centre, filed into Drafts.
 *
 * The message is deliberately plain: a black bar carrying the logo, then
 * paragraphs of text. No buttons, no colour, no specs table. The HTML exists
 * only so the logo can ride along as an inline (CID) attachment; the text
 * part carries the same words for any client that shows plain text.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-school-drafts.ts --dry-run
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-school-drafts.ts --only gomycode
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-school-drafts.ts
 *
 * Never sends: writes to Drafts with X-Unsent: 1.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments, LOGO_CID } from '@/lib/email/layout';
import { buildMime, imapAppend, mailConfig } from './lib/mailkit';

interface Target {
  key: string;
  org: string;
  to: string;
  hook: string;
}

const TARGETS: Target[] = JSON.parse(
  readFileSync(join(process.cwd(), 'scripts/schools.json'), 'utf8'),
);

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};
const flag = (n: string): boolean => process.argv.includes(`--${n}`);

const DRY = flag('dry-run');
const ONLY = (arg('only') ?? '').toLowerCase();
const FROM = (arg('from') ?? '').toLowerCase();
const FROM_NAME = arg('from-name') ?? 'Louay Rjili — Zaino AI';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every paragraph, in order. Subject and body both derive from this. */
function paragraphs(t: Target): string[] {
  return [
    'Bonjour,',
    t.hook,
    `Je suis Louay Rjili, CEO de Zaino AI. Zaino est une passerelle qui donne accès aux principaux modèles d'IA — texte, code, vision — derrière une seule clé, facturée en dinars. Le site : https://zaino-ai.com`,
    `Je vous écris pour deux choses qui vont ensemble. La première : prendre en charge la consommation d'IA de votre établissement. Vos formateurs et vos apprenants utilisent déjà ChatGPT, Claude ou Copilot, souvent avec des comptes personnels, des quotas qui sautent en pleine session et des cartes bancaires en euros. Avec Zaino, tout passe par une clé que vous contrôlez, avec un budget mensuel connu à l'avance, et une facture en dinars que vous pouvez imputer sur votre budget de formation.`,
    `La seconde : sponsoriser vos étudiants. Je propose de financer un accès à Zaino pour une partie de vos apprenants — ceux qui travaillent sur des projets d'IA, de data ou de développement — avec une enveloppe que nous définissons ensemble. C'est un avantage concret que vous pouvez mettre en avant dans votre offre de formation, sans que cela vous coûte quoi que ce soit.`,
    `Si le principe vous intéresse, nous en parlons. Je vous enverrai ensuite les détails — volumes, tarifs, durée, et la forme du partenariat — et vous déciderez ce qui tient chez vous. Si vous préférez, je peux aussi passer vous voir sur votre campus.`,
    `Bien à vous,`,
    'Louay Rjili',
    'CEO, Zaino AI',
    'team@zaino-ai.com · https://zaino-ai.com',
  ];
}

const SUBJECT = 'Zaino AI — votre consommation d\'IA et un accès offert à vos étudiants';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Escape, then turn the bare address and URL into real links. */
function linkify(s: string): string {
  return esc(s)
    .replace(
      /(https:\/\/zaino-ai\.com)/g,
      '<a href="$1" style="color:#1f1f1f;text-decoration:underline;">$1</a>',
    )
    .replace(
      /(team@zaino-ai\.com)/g,
      '<a href="mailto:$1" style="color:#1f1f1f;text-decoration:underline;">$1</a>',
    );
}

/**
 * Plain body with the logo bar on top. A single column of <p> tags at 15px,
 * the same rhythm as a typed message; nothing here tries to look like a
 * marketing template.
 */
function renderHtml(t: Target): string {
  const body = paragraphs(t)
    .map(
      (p, i) =>
        `<p style="margin:0 0 ${i === 0 ? '18' : '16'}px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#1f1f1f;">${linkify(p)}</p>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Zaino AI</title></head>
<body style="margin:0;padding:0;background-color:#ffffff;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;">
    <tr>
      <td style="background-color:#0a0a0a;padding:20px 24px;">
        <a href="https://zaino-ai.com" target="_blank" style="text-decoration:none;">
          <img src="cid:${LOGO_CID}" alt="Zaino AI" width="130" height="31" style="display:block;border:0;outline:none;color:#ffffff;font-size:15px;font-weight:600;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;" />
        </a>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 24px;max-width:600px;">
        ${body}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderText(t: Target): string {
  return paragraphs(t).join('\n\n') + '\n';
}

async function main(): Promise<void> {
  let targets = TARGETS;
  if (ONLY) {
    targets = targets.filter(
      (t) => t.key.includes(ONLY) || t.org.toLowerCase().includes(ONLY),
    );
  }
  if (FROM) {
    const i = targets.findIndex((t) => t.key === FROM);
    if (i === -1) {
      console.error(`--from ${FROM}: no such key`);
      process.exit(2);
    }
    targets = targets.slice(i);
    console.log(`resuming at ${targets[0]?.key} (${targets.length} left)`);
  }
  if (!targets.length) {
    console.error(`No target for --only ${ONLY}`);
    process.exit(2);
  }

  const cfg = mailConfig();
  const logo = logoAttachments()[0] ?? null;
  if (!logo) console.error('warning: logo asset missing, drafts will have no image');

  if (DRY) {
    mkdirSync('/tmp/zaino-schools', { recursive: true });
    for (const t of targets) {
      const f = `/tmp/zaino-schools/${t.key}.html`;
      writeFileSync(f, renderHtml(t), 'utf8');
      console.log(`${t.org.padEnd(26)} → ${t.to.padEnd(38)} [${f}]`);
    }
    console.log(`\n${targets.length} draft(s) rendered. Nothing written to the mailbox.`);
    return;
  }

  let done = 0;
  for (const t of targets) {
    const raw = buildMime({
      fromName: FROM_NAME,
      fromAddress: cfg.user,
      to: t.to,
      replyTo: 'team@zaino-ai.com',
      subject: SUBJECT,
      html: renderHtml(t),
      text: renderText(t),
      logo,
    });
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        await imapAppend({ host: cfg.host, user: cfg.user, pass: cfg.pass, folder: 'Drafts', raw });
        ok = true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`  retry ${attempt}/3 ${t.key}: ${msg}`);
        await wait(1500 * attempt);
      }
    }
    if (!ok) {
      console.error(`FAILED ${t.key} — resume with --from ${t.key}`);
      process.exit(1);
    }
    done++;
    console.log(`draft  ${t.org.padEnd(26)} → ${t.to}`);
    await wait(400);
  }
  console.log(`\n${done} draft(s) in Drafts. Review, then send by hand.`);
}

await main();
