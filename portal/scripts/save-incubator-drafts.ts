#!/usr/bin/env node
/**
 * save-incubator-drafts — dépose une candidature par programme dans Drafts.
 *
 * C'est une CANDIDATURE, pas un partenariat : chaque message dit qui nous
 * sommes, ce qui existe déjà, et ce qu'on demande à CE programme précis.
 * Smart Capital / Startup Act est volontairement exclu.
 *
 *   ... scripts/save-incubator-drafts.ts --dry-run
 *   ... scripts/save-incubator-drafts.ts --only flat6labs
 *   ... scripts/save-incubator-drafts.ts        # écrit dans Drafts
 *
 * Jamais d'envoi : X-Unsent: 1, et l'envoi reste à la main.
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
  program: string;
  greeting: string;
  hook: string;
  ask: string;
  to: string;
  subject: string;
}

const TARGETS: Target[] = [
  {
    key: 'flat6labs',
    societe: 'Flat6Labs Tunisia',
    program: 'Flat6Labs Tunis',
    greeting: 'Bonjour l’équipe Flat6Labs Tunis,',
    hook:
      "Je candidate à votre prochaine cohorte. Zaino AI est une passerelle IA tunisienne déjà en production : les développeurs du pays n’ont aujourd’hui aucun moyen simple de payer un abonnement Claude ou GPT — pas de carte en devises, pas de facture locale — et finissent sur un compte partagé ou un revendeur gris.",
    ask:
      "un accompagnement go-to-market et le pré-amorçage de votre fonds — ce qui me manque n’est pas le produit, c’est la distribution et le premier cercle de clients payants.",
    to: 'Tunis@flat6labs.com',
    subject: 'Candidature Zaino AI — passerelle IA tunisienne, en production',
  },
  {
    key: '216capital',
    societe: '216 Capital',
    program: '216 Capital × Plug and Play',
    greeting: 'Bonjour l’équipe 216 Capital,',
    hook:
      "Je vous écris au sujet de votre accélérateur lancé avec Plug and Play. Zaino AI est une passerelle IA tunisienne en production : une seule clé vers les meilleurs modèles, une facture en dinars payée par D17 — là où la seule alternative pour un développeur tunisien est une carte en devises.",
    ask:
      "entrer dans le programme d’accélération, et profiter du réseau Plug and Play pour la partie distribution — le produit et l’infrastructure sont prêts, c’est le go-to-market qu’il faut accélérer.",
    to: 'hello@216capital.vc',
    subject: 'Candidature Zaino AI — accélérateur 216 Capital × Plug and Play',
  },
  {
    key: 'novation',
    societe: 'Novation City',
    program: 'Novation City (Sousse)',
    greeting: 'Bonjour l’équipe Novation City,',
    hook:
      "Je candidate à votre dispositif d’incubation. Zaino AI est une passerelle IA tunisienne en production, facturée en dinars : une seule clé vers les meilleurs modèles, avec le compteur et le quota autour — utile en particulier aux entreprises industrielles et de santé du pôle de Sousse, qui ont des cas d’usage IA concrets mais aucun moyen simple de les payer.",
    ask:
      "l’incubation et la mise en relation avec les entreprises hébergées sur votre technopôle — c’est là que se trouvent mes premiers clients, pas dans le grand public.",
    to: 'contact@novationcity.com',
    subject: 'Candidature Zaino AI — incubation à Novation City',
  },
  {
    key: 'elgazala',
    societe: 'Elgazala Incubator',
    program: 'Elgazala Incubator (Ariana)',
    greeting: 'Bonjour l’équipe Elgazala,',
    hook:
      "Je candidate à votre incubateur. Zaino AI est une passerelle IA tunisienne en production : une seule clé, une facture en dinars par D17, et plus de 1 500 tests automatisés au vert — le produit est construit, il faut maintenant le commercialiser.",
    ask:
      "l’incubation et l’accès à l’écosystème ICT du technopôle — hébergement, mentorat et mise en relation avec vos entreprises résidentes.",
    to: 'contact@elgazala.tn',
    subject: 'Candidature Zaino AI — incubateur Elgazala',
  },
  {
    key: 'code',
    societe: 'CODE',
    program: 'CODE — Centre d’Orientation et de Développement Économique',
    greeting: 'Bonjour,',
    hook:
      "Je candidate à votre accompagnement. Zaino AI est une passerelle IA tunisienne en production, facturée en dinars : une seule clé vers les meilleurs modèles, pensée pour les PME qui n’ont ni carte en devises ni service informatique pour gérer quatre fournisseurs.",
    ask:
      "un accompagnement au développement commercial et la mise en relation avec les PME de votre réseau — mon produit est prêt, mon besoin est la distribution.",
    to: 'contact@code.tn',
    subject: 'Candidature Zaino AI — accompagnement CODE',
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
const TEMPLATE = join(process.cwd(), 'lib/email/templates/app-incubator.html');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderHtml(t: Target): string {
  const html = readFileSync(TEMPLATE, 'utf8')
    .replace(/\{\{GREETING\}\}/g, esc(t.greeting))
    .replace(/\{\{PROGRAM\}\}/g, esc(t.program))
    .replace(/\{\{HOOK\}\}/g, esc(t.hook))
    .replace(/\{\{ASK\}\}/g, esc(t.ask));
  const left = html.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus (${t.key}): ${[...new Set(left)].join(', ')}`);
  return html;
}

function renderText(t: Target): string {
  return (
    `${t.greeting}\n\n` +
    `${t.hook}\n\n` +
    `Zaino AI vend aux développeurs tunisiens un accès aux meilleurs modèles — une seule clé, une facture en dinars, payée par D17 — là où la seule alternative aujourd'hui est une carte bancaire en devises ou un compte partagé. Le produit n'est pas le modèle : c'est le compteur, le quota et la facturation autour.\n\n` +
    `Ce qui existe déjà :\n` +
    `- Produit : passerelle LLM en production, compatible OpenAI et Anthropic, cinq offres de 39 à 500 DT/mois.\n` +
    `- Paiement : D17 en production (validation humaine, idempotente) ; rail carte implémenté, en mode test.\n` +
    `- Ingénierie : plus de 1 500 tests automatisés au vert, 57 migrations tracées, un seul VPS, déploiement continu.\n` +
    `- Équipe : un fondateur, ingénieur full-stack et IA, basé à Tunis.\n` +
    `- Stade : produit prêt, premiers clients payants en cours d'acquisition. Pas encore de revenu récurrent à montrer.\n\n` +
    `Ce que je viens chercher : ${t.ask}\n\n` +
    `Je peux vous envoyer le dossier complet — architecture, modèle économique, plan des 12 prochains mois, et une démo en direct de la passerelle. Dites-moi le format que vous préférez.\n\n` +
    `Bien à vous,\nLouay Rjili\nFondateur, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`
  );
}

async function main(): Promise<void> {
  let targets = TARGETS;
  if (ONLY) targets = targets.filter((t) => t.key.includes(ONLY) || t.societe.toLowerCase().includes(ONLY));
  if (!targets.length) { console.error(`Aucune cible pour --only ${ONLY}`); process.exit(2); }

  const cfg = mailConfig();
  const logo = logoAttachments()[0] ?? null;

  if (DRY) {
    mkdirSync('/tmp/zaino-incub', { recursive: true });
    for (const t of targets) {
      const html = renderHtml(t);
      const f = `/tmp/zaino-incub/${t.key}.html`;
      writeFileSync(f, html, 'utf8');
      console.log(`✔ ${t.societe.padEnd(20)} → ${t.to.padEnd(28)} ${html.length}o  [${f}]`);
    }
    console.log(`\n${targets.length} candidature(s) rendue(s). Rien d'écrit.`);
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
    console.log(`✔ brouillon  ${t.societe.padEnd(20)} → ${t.to}`);
  }
  console.log(`\n${targets.length} brouillon(s) dans Drafts. À relire, puis envoyer à la main.`);
}

await main();
