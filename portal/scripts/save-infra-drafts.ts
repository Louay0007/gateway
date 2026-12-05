#!/usr/bin/env node
/**
 * save-infra-drafts — dépose un brouillon par datacenter dans Drafts.
 *
 * Même deal que FelCloud (héberger Zaino chez eux ↔ leur ouvrir une ligne
 * d'IA à ta charge), mais chaque message porte une accroche qui parle de
 * LEUR infrastructure — pas un copier-coller générique.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-infra-drafts.ts --dry-run          # rend, n'écrit rien
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-infra-drafts.ts --only solecrypt   # un seul
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-infra-drafts.ts                    # tous
 *
 * Le script n'envoie JAMAIS : il écrit dans Drafts, avec X-Unsent: 1.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments } from '@/lib/email/layout';
import { buildMime, imapAppend, mailConfig } from './lib/mailkit';

interface Target {
  key: string;
  societe: string;
  greeting: string;
  /** Ce qui rend leur infra unique — la première phrase du mail. */
  accroche: string;
  /** Les specs demandées, propres à leur offre. */
  specs: string[];
  to: string;
  subject: string;
}

/** Volume offert à chaque partenaire, en tokens partagés/mois. */
const TOKEN_GRANT = process.env.REPLY_TOKEN_GRANT ?? '30 millions de tokens';

const TARGETS: Target[] = [
  {
    key: 'solecrypt',
    societe: 'SoleCrypt',
    greeting: 'Bonjour M. Ben Gacem,',
    accroche:
      "Votre campus de Bizerte est pensé pour l'IA et pour l'énergie — un locataire dont le métier EST l'IA, qui paie en dinars et consomme de la capacité déjà installée, s'inscrit exactement dans la logique que vous défendez avec Schneider Electric.",
    specs: [
      '2 à 4 vCPU, 8–16 Go de RAM, 100–200 Go NVMe',
      'Réseau public + accès sortant vers les fournisseurs de modèles',
      'Sauvegardes automatiques et supervision 24/7',
      'Mensualité en dinars, engagement 12 mois',
    ],
    to: 'contact@solecrypt.com',
    subject: "Héberger Zaino sur votre campus de Bizerte — échange service à service",
  },
  {
    key: 'dataxion',
    societe: 'DataXion',
    greeting: 'Bonjour,',
    accroche:
      "Vous êtes le seul datacenter tunisien certifié Tier IV sur plans, avec deux arrivées STEG et une distribution 2N : c'est précisément le niveau de service qu'un opérateur d'IA veut afficher à ses clients. Je propose d'y installer Zaino, et de vous ouvrir l'IA en retour.",
    specs: [
      '2 à 4 vCPU, 8–16 Go de RAM, 100–200 Go NVMe',
      'Colocation d\'une baie ou VM dans votre offre cloud',
      'SLA écrit (99,9 % ou mieux), sauvegardes hors site',
      'Mensualité en dinars, engagement 12 mois',
    ],
    to: 'info@dataxion.com',
    subject: "Un locataire IA pour El Agba — Zaino AI, échange service à service",
  },
  {
    key: 'eo',
    societe: 'EO Data Center',
    greeting: 'Bonjour,',
    accroche:
      "Votre positionnement de point d'échange neutre à Enfidha, avec un SLA contractuel de 99,9 % et une certification PCI-DSS, est exactement ce qu'il faut à un service d'IA qui doit être joignable par tous les opérateurs du pays. Je propose d'y héberger Zaino, et de vous ouvrir l'IA en retour.",
    specs: [
      '2 à 4 vCPU, 8–16 Go de RAM, 100–200 Go NVMe',
      'Accès multi-opérateurs (votre point d\'échange)',
      'Sauvegardes automatiques et supervision 24/7',
      'Mensualité en dinars, engagement 12 mois',
    ],
    to: 'contact@eodatacenter.com',
    subject: 'Héberger Zaino à Enfidha — échange service à service',
  },
  {
    key: 'nextstep',
    societe: 'Next Step IT',
    greeting: 'Bonjour,',
    accroche:
      "Vous avez déjà un axe cloud souverain N-Cloud, un SOC opéré en Tunisie et des événements sur l'infrastructure IA : vous n'avez pas besoin qu'on vous explique le sujet. Ce qui manque encore, c'est la passerelle de modèles elle-même — et c'est exactement ce que Zaino apporte, hébergé chez vous.",
    specs: [
      '2 à 4 vCPU, 8–16 Go de RAM, 100–200 Go NVMe dans votre cloud N-Cloud',
      'Réseau et supervision via votre SOC',
      'Option : votre marque sur l\'interface pour vos 900+ clients',
      'Mensualité en dinars, engagement 12 mois',
    ],
    to: 'contact@nextstep-it.com',
    subject: 'La brique modèles pour votre cloud N-Cloud — Zaino AI',
  },
];

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};
const flag = (n: string): boolean => process.argv.includes(`--${n}`);

const DRY = flag('dry-run');
const ONLY = (arg('only') ?? '').toLowerCase();
const FROM_NAME = arg('from-name') ?? 'Louay Rjili — Zaino AI';

const TEMPLATE = join(process.cwd(), 'lib/email/templates/partner-infra.html');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderHtml(t: Target): string {
  const html = readFileSync(TEMPLATE, 'utf8');
  const specs = t.specs
    .map(
      (s, i) =>
        `<tr><td valign="top" style="padding:0 0 8px 0;width:18px;color:#4922e5;font-weight:700;font-family:Arial,sans-serif;">${i + 1}</td>` +
        `<td class="dm-body-text" style="padding:0 0 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#52525b;">${esc(s)}</td></tr>`,
    )
    .join('');
  const out = html
    .replace(/\{\{GREETING\}\}/g, esc(t.greeting))
    .replace(/\{\{ACCROCHE\}\}/g, esc(t.accroche))
    .replace(/\{\{SOCIETE\}\}/g, esc(t.societe))
    .replace(/\{\{TOKEN_GRANT\}\}/g, esc(TOKEN_GRANT))
    .replace(/\{\{SPECS_ROWS\}\}/g, specs);
  const left = out.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus (${t.key}): ${[...new Set(left)].join(', ')}`);
  return out;
}

function renderText(t: Target): string {
  return (
    `${t.greeting}\n\n` +
    `Je suis Louay Rjili, fondateur de Zaino AI (Tunis). Je vous propose deux choses qui se répondent : je déploie Zaino dans votre infrastructure, et en échange je vous ouvre une ligne d'IA à ma charge.\n\n` +
    `C'est un échange service à service, pas de la revente : vous êtes mon hébergeur, je suis votre fournisseur d'IA. Aucune marque blanche, aucun client à vous céder.\n\n` +
    `${t.accroche}\n\n` +
    `1. Je déploie chez vous. La passerelle Zaino tourne sur vos machines — réseau, sauvegardes, supervision — et je paie l'hébergement en dinars, sur votre facture.\n` +
    `2. Vous consommez l'IA, je la paie. Je vous ouvre un accès à Zaino (quatre modèles derrière une seule API, compatible OpenAI et Anthropic) avec ${TOKEN_GRANT} par mois à ma charge, pour vos équipes.\n` +
    `3. On cale le reste ensemble : mensualité d'hébergement, enveloppe de tokens, durée.\n\n` +
    `Ce que je demanderais concrètement :\n` +
    t.specs.map((s) => `- ${s}`).join('\n') +
    `\n\nSi cela vous intéresse, je vous envoie la proposition complète (specs, enveloppe, contrat type).\n\n` +
    `Bien à vous,\nLouay Rjili\nFondateur, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`
  );
}

async function main(): Promise<void> {
  let targets = TARGETS;
  if (ONLY) targets = targets.filter((t) => t.key.includes(ONLY) || t.societe.toLowerCase().includes(ONLY));
  if (!targets.length) {
    console.error(`Aucune cible pour --only ${ONLY}`);
    process.exit(2);
  }

  const cfg = mailConfig();
  const logo = logoAttachments()[0] ?? null;

  if (DRY) {
    mkdirSync('/tmp/zaino-infra', { recursive: true });
    for (const t of targets) {
      const html = renderHtml(t);
      const f = `/tmp/zaino-infra/${t.key}.html`;
      writeFileSync(f, html, 'utf8');
      console.log(`✔ ${t.societe.padEnd(16)} → ${t.to.padEnd(30)} ${html.length}o  [${f}]`);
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
      html: renderHtml(t),
      text: renderText(t),
      logo,
    });
    await imapAppend({ host: cfg.host, user: cfg.user, pass: cfg.pass, folder: 'Drafts', raw });
    console.log(`✔ brouillon  ${t.societe.padEnd(16)} → ${t.to}`);
  }
  console.log(`\n${targets.length} brouillon(s) dans Drafts. À relire, puis envoyer à la main.`);
}

await main();
