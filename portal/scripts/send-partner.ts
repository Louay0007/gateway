#!/usr/bin/env node
/**
 * send-partner — envoi groupé du suivi ESAT (partenariat Zaino AI).
 *
 * Lit portal/scripts/partners.json (une entrée par société : société,
 * e-mails, accroche personnalisée), rend le gabarit
 * lib/email/templates/partner-esat.html par destinataire, et envoie via la
 * même pile que le reste du produit (SMTP réel + logo CID).
 *
 *   # aperçu (aucun envoi) — écrit les HTML dans /tmp et affiche le plan
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/send-partner.ts --dry-run
 *
 *   # envoyer un seul destinataire à soi-même pour se relire
 *   ... scripts/send-partner.ts --test team@zaino-ai.com --only SAFOZi
 *
 *   # envoi réel (demande une confirmation explicite)
 *   ... scripts/send-partner.ts --send --confirm
 *
 * GARDE-FOUS. Un envoi réel exige --send ET --confirm : un `--send` seul
 * n'envoie rien. Les entrées sans e-mail valide sont SAUTÉES et listées,
 * jamais envoyées avec un champ vide. La cadence par défaut (3 s) reste
 * sous les limites du fournisseur.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments } from '@/lib/email/layout';
import { sendEmail } from '@/lib/email';

interface Partner {
  societe: string;
  emails: string[];
  greeting: string;
  accroche: string;
  skip?: boolean;
}

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};
const flag = (n: string): boolean => process.argv.includes(`--${n}`);

const SEND = flag('send');
const CONFIRM = flag('confirm');
const DRY = flag('dry-run');
const TEST_TO = arg('test');
const ONLY = (arg('only') ?? '').toLowerCase();
const DELAY_MS = Number(arg('delay') ?? 3000);
const SIGNATAIRE = arg('signer') ?? process.env.REPLY_SENDER_NAME ?? 'Louay Rjili, fondateur — Zaino AI';
const REPLY_TO = process.env.REPLY_TO ?? 'team@zaino-ai.com';

const SUBJECTS: Record<string, string> = {
  default: 'Suite au forum ESAT — partenariat Zaino AI',
};
const DEFAULT_SUBJECT = SUBJECTS.default!;
// `noUncheckedIndexedAccess` makes both lookups `string | undefined`; the
// final literal is the floor, so the subject is always a string.
const subjectFor = (p: Partner) =>
  arg('subject') ?? SUBJECTS[p.societe] ?? SUBJECTS.default ?? DEFAULT_SUBJECT;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

function load(): Partner[] {
  const raw = readFileSync(join(process.cwd(), 'scripts/partners.json'), 'utf8');
  const list = JSON.parse(raw) as Partner[];
  return list.filter((p) => !p.skip);
}

function render(p: Partner): { html: string; text: string } {
  const template = readFileSync(
    join(process.cwd(), 'lib/email/templates/partner-esat.html'),
    'utf8',
  );
  const html = template
    .replace(/\{\{GREETING\}\}/g, esc(p.greeting))
    .replace(/\{\{ACCROCHE\}\}/g, esc(p.accroche))
    .replace(/\{\{SIGNATAIRE\}\}/g, esc(SIGNATAIRE))
    .replace(/\{\{SOCIETE\}\}/g, esc(p.societe));
  const left = html.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus: ${[...new Set(left)].join(', ')}`);
  const text =
    `${p.greeting}\n\n${p.accroche}\n\n` +
    `Pour rappel, Zaino AI est une passerelle unique vers les meilleurs modèles (fast, smart, frontier, fable), ` +
    `une seule clé API, compatible OpenAI et Anthropic.\n\n` +
    `Ce que nous proposons :\n` +
    `- Revendeur / white-label : proposez Zaino à vos clients sous votre marque, avec votre marge.\n` +
    `- Intégration produit : ajoutez une brique IA à votre catalogue sans R&D.\n` +
    `- Capacité partagée : un pool de tokens commun, sans plafond par minute, facturé en dinars.\n\n` +
    `Si cela vous intéresse, nous pouvons en parler.\n\n` +
    `Bien à vous,\n${SIGNATAIRE}\nteam@zaino-ai.com · https://zaino-ai.com\n`;
  return { html, text };
}

async function main(): Promise<void> {
  let partners = load();
  if (ONLY) partners = partners.filter((p) => p.societe.toLowerCase().includes(ONLY));
  if (!partners.length) {
    console.error('Aucun destinataire (vérifiez --only ou partners.json).');
    process.exit(2);
  }

  if (DRY || (!SEND && !TEST_TO)) {
    mkdirSync('/tmp/zaino-esat', { recursive: true });
    for (const p of partners) {
      const { html } = render(p);
      const f = `/tmp/zaino-esat/${p.societe.replace(/[^a-z0-9]+/gi, '-')}.html`;
      writeFileSync(f, html, 'utf8');
      const ok = p.emails.length > 0 && p.emails.every((e) => EMAIL_RE.test(e));
      console.log(`${ok ? '✔' : '✘'} ${p.societe.padEnd(42)} → ${p.emails.join(', ') || '(aucun e-mail)'}  [${f}]`);
    }
    console.log(`\n${partners.length} destinataire(s). Aucun envoi (mode aperçu).`);
    console.log('Envoi réel : ajoutez --send --confirm (et --test vous@… pour un essai).');
    return;
  }

  if (SEND && !CONFIRM) {
    console.error('Refus : --send exige --confirm. Rien n\'a été envoyé.');
    process.exit(2);
  }

  const queue = TEST_TO
    ? partners.slice(0, 1).map((p) => ({ ...p, emails: [TEST_TO] }))
    : partners;

  let sent = 0;
  let skipped = 0;
  for (const p of queue) {
    // `noUncheckedIndexedAccess` keeps `valid[0]` as `string | undefined` even
    // after the length check, so it is pulled into a local once and narrowed
    // here; every use below then reads a plain `string`.
    const recipient = p.emails.find((e) => EMAIL_RE.test(e));
    if (!recipient) {
      console.log(`—  ${p.societe.padEnd(42)} ignoré (aucun e-mail valide)`);
      skipped++;
      continue;
    }
    const { html, text } = render(p);
    try {
      const r = await sendEmail({
        to: recipient,
        subject: subjectFor(p),
        text,
        html,
        attachments: logoAttachments(),
        replyTo: REPLY_TO,
      });
      console.log(`✔  ${p.societe.padEnd(42)} → ${recipient}  (id ${r.id ?? 'n/a'})`);
      sent++;
    } catch (e) {
      console.error(`✘  ${p.societe.padEnd(42)} → ${recipient}  ${e instanceof Error ? e.message : e}`);
    }
    if (DELAY_MS > 0) await new Promise((r) => setTimeout(r, DELAY_MS));
  }
  console.log(`\nTerminé : ${sent} envoyé(s), ${skipped} ignoré(s).`);
}

await main();
