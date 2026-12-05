#!/usr/bin/env node
/**
 * save-summit-drafts — un brouillon par sommet IA, dans Drafts.
 *
 * Même demande partout : une place dans le programme startups, obtenue en
 * nature (stand, ticket, voyage) plutôt qu'en dinars. Ce qui change d'une
 * cible à l'autre est l'accroche, la date et l'adresse — jamais le fond.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-summit-drafts.ts --dry-run          # rend, n'écrit rien
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-summit-drafts.ts --only gitex       # une seule cible
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-summit-drafts.ts                    # toutes
 *
 * Le script n'envoie JAMAIS : il écrit dans Drafts, avec X-Unsent: 1.
 *
 * CHAQUE ADRESSE CI-DESSOUS A ÉTÉ LUE SUR UNE PAGE OFFICIELLE le 2026-12-05,
 * pas devinée. Les organisations qui ne publient qu'un formulaire (Web Summit,
 * Africa Tech Summit, IEEE) n'ont PAS d'entrée ici : leur écrire supposerait
 * une adresse inventée, et le §1 du handoff l'interdit.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments } from '@/lib/email/layout';
import { buildMime, imapAppend, mailConfig } from './lib/mailkit';

interface Target {
  key: string;
  /** Ce qui apparaît sous le logo et dans l'objet. */
  event: string;
  dates: string;
  place: string;
  /** Le programme tel que l'organisateur le nomme lui-même. */
  programme: string;
  greeting: string;
  /** Pourquoi ce sommet-là, pour nous. Deux phrases, spécifiques. */
  accroche: string;
  /** Ce que nous demandons / apportons, en lignes numérotées. */
  ask: string[];
  to: string;
  subject: string;
}

const TARGETS: Target[] = [
  {
    key: 'vivatech',
    event: 'VivaTech 2027',
    dates: '16–19 June 2027',
    place: 'Paris Expo, Porte de Versailles',
    programme: 'the VivaTech startup programme',
    greeting: 'Hello,',
    accroche:
      "VivaTech is the one European event where a Tunisian gateway is not exotic: your Africa-focused programming and your investor base are the reason I am writing to you rather than to a local salon. A booth in the startup hall would put us in front of the buyers who currently pay a European reseller for tokens we already sell in dinars.",
    ask: [
      'A place in the startup programme: a starter booth or a shared pavilion stand, at the startup rate.',
      'Access to Investors Office Hours and the “Big List” directory shared with investors.',
      'In return: our whole team on the stand for four days, a live demo of the gateway and the coding app, and a written case study for your Africa programme afterwards.',
      'If fees apply, send the startup rate card and I will tell you immediately whether we can cover it — I will not waste your time on a package we cannot afford.',
    ],
    to: 'startups@vivatech.com',
    subject: 'Zaino AI — startup application, VivaTech 2027',
  },
  {
    key: 'hellotomorrow',
    event: 'Hello Tomorrow Summit 2027',
    dates: '2–3 June 2027',
    place: 'Amsterdam',
    programme: 'the Deep Tech Pioneer track',
    greeting: 'Hello,',
    accroche:
      "Your Investor Day is the single most useful room we could be in: 300+ VCs and CVCs in pre-arranged meetings, at the stage where a pre-revenue infrastructure company is actually fundable. We build a model-access layer with our own self-hosted embeddings and rerank on CPU — the engineering is the product, not the marketing around it.",
    ask: [
      'Deep Tech Pioneer recognition, which also opens the Global Challenge and the discounted Summit ticket.',
      'A place at Investor Day, and a booth if Pioneers can still book one.',
      'In return: a technical demo a non-specialist can follow in five minutes — one key, four model tiers, embeddings and rerank on our own hardware.',
      'Note on timing: I am aware the 2027 Challenge closed on 30 November. I am writing about the Pioneer track and the Summit, not to reopen a closed call.',
    ],
    to: 'contact@hello-tomorrow.org',
    subject: 'Zaino AI — Deep Tech Pioneer application and Summit 2027',
  },
  {
    key: 'wsai',
    event: 'World Summit AI Amsterdam 2027',
    dates: '6–7 October 2027',
    place: 'Amsterdam',
    programme: 'The Accelerator',
    greeting: 'Hello,',
    accroche:
      "The Accelerator is explicitly for pre-seed and seed AI companies with under €3M raised, which is exactly our stage — and your audience is enterprise buyers rather than other vendors. That matters to us: our customers are companies consolidating their AI spend, and one introduction there is worth a hundred impressions.",
    ask: [
      'A pod in The Accelerator, and the pod-and-speaking option if it is still available.',
      'Startup-priced tickets for the team if the pod allocation is already gone.',
      'In return: a working gateway on the pod, not a slide — visitors bring their own key and watch a real call return.',
      'Please send the current pod price and what it includes, so we can decide on facts rather than on last year’s page.',
    ],
    to: 'hello@worldsummit.ai',
    subject: 'Zaino AI — Accelerator pod application, World Summit AI 2027',
  },
  {
    key: '4yfn',
    event: '4YFN Barcelona 2027',
    dates: '1–4 March 2027',
    place: 'Fira Gran Via, Barcelona',
    programme: 'the 4YFN startup programme',
    greeting: 'Hello,',
    accroche:
      "4YFN runs beside MWC, which means the room is telecoms and infrastructure buyers — the exact people a dinars-priced gateway is useful to, because their alternative is a dollar invoice and a foreign card. Your Africa delegations are the other half of the reason: the product is built for that market and has never been shown in Europe.",
    ask: [
      'A startup stand or a shared delegation stand at the 4YFN rate.',
      'A place in the curated investor meetings if any remain for 2027.',
      'In return: a live demo of the API and the browser app, and a short written piece for your Africa community on what a locally-priced LLM gateway changes for a Tunisian developer.',
      'I understand the 4YFN Awards closed in October 2026; this is an application to exhibit, not to the Awards.',
    ],
    to: 'startups@4yfn.com',
    subject: 'Zaino AI — startup exhibition application, 4YFN 2027',
  },
  {
    key: 'gitex',
    event: 'GITEX Africa 2027',
    dates: '26–28 April 2027',
    place: 'Marrakech, Morocco',
    programme: 'a North Star Africa startup pod',
    greeting: 'Hello,',
    accroche:
      "GITEX Africa is the only large event where our two markets meet in one hall: the Maghreb buyers we sell to, and the investors who fund the infrastructure behind them. North Star Africa is the right home for us — a startup pod, not an enterprise stand, and a Supernova Challenge entry alongside it.",
    ask: [
      'A startup pod in North Star Africa, and the 2027 startup rate.',
      'Confirmation of how to enter the Supernova Challenge as an exhibiting startup — the portal asks for an English pitch video under 60 seconds, which we can supply.',
      'In return: a live gateway demo on the pod and a Moroccan pilot offer — we are actively looking for a local datacenter to host in, which is a story your floor will find concrete.',
      'Send the pod price and the stand options, and I will come back within two days.',
    ],
    to: 'sales@gitexafrica.com',
    subject: 'Zaino AI — North Star Africa startup pod, GITEX Africa 2027',
  },
  {
    key: 'aitop',
    event: 'All Things AI 2027',
    dates: '18–20 April 2027',
    place: 'Raleigh, North Carolina',
    programme: 'a startup sponsorship',
    greeting: 'Hello,',
    accroche:
      "Your audience is people putting AI to work inside a business, which is a better fit for a metered gateway than a research conference would be. I am also drawn to the scholarship programme: we run a Tunisian product with a genuinely lower price point, and the argument we make to a buyer is the same one we would make to a student — the bill should not decide who gets to build.",
    ask: [
      'The lowest sponsorship tier that includes a table, plus a scholarship partnership if one exists.',
      'Whether a remote or recorded session is possible — I would rather speak from Tunis than not speak at all.',
      'In return: a live demo, and a short written comparison of what a call costs on our gateway versus a US reseller, for your attendees to take away.',
      'Please send the 2027 prospectus and the tier prices; the 2026 page is what I have been reading.',
    ],
    to: 'sponsors@allthingsai.org',
    subject: 'Zaino AI — startup sponsorship enquiry, All Things AI 2027',
  },
  {
    key: 'raise',
    event: 'RAISE Summit 2027',
    dates: 'July 2027',
    place: 'Palais des Congrès, Paris',
    programme: 'a startup place',
    greeting: 'Hello,',
    accroche:
      "RAISE is a French-speaking room within a short flight of Tunis, which makes it the cheapest serious introduction to European investors available to us. Your model — bespoke sponsorship rather than off-the-shelf packages — is also the only one we can afford at our stage, because it can be built around what we actually have to give.",
    ask: [
      'A startup place, or the smallest bespoke presence you can build around a pre-revenue company.',
      'Priority access to the 2027 sponsorship framework as soon as it is confirmed.',
      'In return: a live demo, and a French-language presentation of the gateway — French is the working language of our market, and most Tunisian developers would rather read it than English.',
      'Tell me the floor and the entry price for a startup, and I will answer the same week.',
    ],
    to: 'raisesupport@raisesummit.com',
    subject: 'Zaino AI — startup participation, RAISE 2027',
  },
  {
    key: 'aie',
    event: "AI Engineer World's Fair 2027",
    dates: '29 June – 2 July 2027',
    place: 'Moscone West, San Francisco',
    programme: 'a startup or community sponsorship',
    greeting: 'Hello,',
    accroche:
      "This is the one audience that will read our API surface rather than our landing page, and the one conference where being OpenAI- and Anthropic-compatible is a technical talking point instead of a marketing line. We also serve the Responses format — a shim most gateways do not have — and this is the room that understands why that matters.",
    ask: [
      'The startup or community sponsorship tier, or a shared expo space.',
      'A talk or a lightning slot on serving three wire formats from one gateway, if the CFP is still open.',
      'In return: an honest engineering talk with numbers — latency split, streaming behaviour, what broke and what we fixed.',
      'Send the 2027 sponsor deck; the page says 2027 sponsorship is already open.',
    ],
    to: 'sponsorships@ai.engineer',
    subject: "Zaino AI — sponsorship and talk proposal, AI Engineer World's Fair 2027",
  },
  {
    key: 'seoul',
    event: 'AI Summit Seoul 2027',
    dates: '11–13 August 2027',
    place: 'COEX, Seoul',
    programme: 'the startup zone',
    greeting: 'Hello,',
    accroche:
      "Your expo pass gives access to the startup zone, and your themes list sovereign AI — which is precisely what we sell: a country’s developers buying model access on a local invoice instead of a foreign card. A Tunisian gateway is a small market story, but it is the same story Korea tells about its own AI stack, and that is why I think it belongs on your floor.",
    ask: [
      'A place in the startup zone, and the expo rates for a small team.',
      'Whether the startup zone includes any speaking or demo slot.',
      'In return: a live demo and a short written note on what a sovereign gateway looks like when the currency is not the dollar.',
      'Please send the startup zone terms and the booth cost.',
    ],
    to: 'lucy@dmkglobal.co.kr',
    subject: 'Zaino AI — startup zone enquiry, AI Summit Seoul 2027',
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

const TEMPLATE = join(process.cwd(), 'lib/email/templates/summit-application.html');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderHtml(t: Target): string {
  const rows = t.ask
    .map(
      (s, i) =>
        `<tr><td valign="top" style="padding:0 0 8px 0;width:18px;color:#4922e5;font-weight:700;font-family:Arial,sans-serif;">${i + 1}</td>` +
        `<td class="dm-body-text" style="padding:0 0 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#52525b;">${esc(s)}</td></tr>`,
    )
    .join('');
  const out = readFileSync(TEMPLATE, 'utf8')
    .replace(/\{\{GREETING\}\}/g, esc(t.greeting))
    .replace(/\{\{EVENT_NAME\}\}/g, esc(t.event))
    .replace(/\{\{EVENT_DATES\}\}/g, esc(t.dates))
    .replace(/\{\{EVENT_PLACE\}\}/g, esc(t.place))
    .replace(/\{\{PROGRAMME_ASK\}\}/g, esc(t.programme))
    .replace(/\{\{ACCROCHE\}\}/g, esc(t.accroche))
    .replace(/\{\{ASK_ROWS\}\}/g, rows);
  const left = out.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus (${t.key}): ${[...new Set(left)].join(', ')}`);
  return out;
}

function renderText(t: Target): string {
  return (
    `${t.greeting}\n\n` +
    `I am Louay Rjili, founder of Zaino AI in Tunis, Tunisia. We run an AI gateway that sells model access priced and invoiced in Tunisian dinars — one key, OpenAI- and Anthropic-compatible, four model tiers plus embeddings and rerank. It is live in production today, not a prototype.\n\n` +
    `I would like to apply — ${t.programme} — for the ${t.event} (${t.dates}, ${t.place}).\n\n` +
    `What exists today:\n` +
    `1. A live API at api.zaino-ai.com — OpenAI chat, Anthropic messages and the Responses format, plus embeddings and rerank, one key across all of them.\n` +
    `2. A product, not a wrapper: metering, per-key quotas, five subscription tiers from 39 DT, a customer console, a staff console, and a working local payment rail.\n` +
    `3. A client that installs: a desktop coding agent, a VS Code extension, and a browser app that runs without an install.\n` +
    `4. No recurring revenue yet. I would rather say that plainly than dress it up: there is nothing to show on a monthly-revenue slide, and this application is part of how I intend to change it.\n\n` +
    `${t.accroche}\n\n` +
    `What I am asking for — and what I bring:\n` +
    t.ask.map((s, i) => `${i + 1}. ${s}`).join('\n') +
    `\n\nIf a place is possible, tell me which programme and which form, and I will complete the application the same week. I can send a twelve-slide deck, a two-page summary and a live demo link on request — and I am happy to be interviewed on a call in English or French.\n\n` +
    `Best regards,\nLouay Rjili\nFounder, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`
  );
}

async function main(): Promise<void> {
  let targets = TARGETS;
  if (ONLY) targets = targets.filter((t) => t.key.includes(ONLY) || t.event.toLowerCase().includes(ONLY));
  if (!targets.length) {
    console.error(`Aucune cible pour --only ${ONLY}`);
    process.exit(2);
  }

  const cfg = mailConfig();
  const logo = logoAttachments()[0] ?? null;

  if (DRY) {
    mkdirSync('/tmp/zaino-summits', { recursive: true });
    for (const t of targets) {
      const html = renderHtml(t);
      const f = `/tmp/zaino-summits/${t.key}.html`;
      writeFileSync(f, html, 'utf8');
      console.log(`✔ ${t.key.padEnd(14)} → ${t.to.padEnd(34)} ${html.length}o  [${f}]`);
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
    console.log(`✔ brouillon  ${t.key.padEnd(14)} → ${t.to}`);
  }
  console.log(`\n${targets.length} brouillon(s) dans Drafts. À relire, puis envoyer à la main.`);
}

await main();
