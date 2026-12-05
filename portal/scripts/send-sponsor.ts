#!/usr/bin/env node
/**
 * send-sponsor — envoi réel de la vague « parrainage ».
 *
 * Lit la MÊME liste que save-sponsor-drafts.ts (scripts/lib/sponsor-targets.ts),
 * rend le même gabarit, et envoie par la pile du produit (SMTP + logo CID).
 *
 *   # aperçu : qui recevrait quoi, aucun envoi
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/send-sponsor.ts
 *
 *   # s'envoyer un exemplaire à soi-même avant d'engager 14 destinataires
 *   ... scripts/send-sponsor.ts --test team@zaino-ai.com --only esprit
 *
 *   # envoi réel (exige les DEUX drapeaux)
 *   ... scripts/send-sponsor.ts --send --confirm
 *
 * GARDE-FOUS. Un envoi réel exige --send ET --confirm : --send seul n'envoie
 * rien. Une adresse qui ne passe pas EMAIL_RE est SAUTÉE et listée, jamais
 * envoyée à vide. La cadence par défaut (4 s) reste sous les limites de
 * Private Email, qui coupe au-delà d'un certain volume par minute — la vague
 * infrastructure avait déjà envoyé cinq messages en trente secondes sans
 * incident, mais quatorze d'un coup est un autre ordre de grandeur.
 *
 * CE QUE CE SCRIPT NE FAIT PAS. Il n'archive rien dans `Sent` : SMTP ne
 * dépose aucune copie, et l'ARCHIVE IMAP est un second travail. La preuve
 * d'envoi est l'identifiant rendu par le serveur, et les bounces.
 */

import './env.mjs';
import './env-root.mjs';

import { logoAttachments } from '@/lib/email/layout';
import { sendEmail } from '@/lib/email';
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

const SEND = flag('send');
const CONFIRM = flag('confirm');
const TEST_TO = arg('test');
const ONLY = (arg('only') ?? '').toLowerCase();
const DELAY_MS = Number(arg('delay') ?? 4000);
/**
 * Clés déjà parties qu'il ne faut PAS renvoyer. Private Email refuse au-delà
 * d'un certain nombre de messages par expéditeur et par heure
 * (« 554 5.7.1 … too many messages from sender in last 60 minutes »), donc une
 * vague se reprend en plusieurs passes — et une reprise ne doit jamais
 * réexpédier ce que la passe précédente a accepté.
 */
const EXCLUDE = new Set(
  (arg('exclude') ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
const REPLY_TO = process.env.REPLY_TO ?? 'team@zaino-ai.com';

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

async function main(): Promise<void> {
  let targets = SPONSOR_TARGETS;
  if (ONLY) targets = targets.filter((t) => t.key.includes(ONLY) || t.org.toLowerCase().includes(ONLY));
  const excluded = targets.filter((t) => EXCLUDE.has(t.key));
  targets = targets.filter((t) => !EXCLUDE.has(t.key));
  if (excluded.length) console.log(`Ignorées (--exclude) : ${excluded.map((t) => t.key).join(', ')}\n`);
  if (!targets.length) {
    console.error(`Plus aucune cible à envoyer (--only ${ONLY}, --exclude ${[...EXCLUDE].join(',')}).`);
    process.exit(2);
  }

  // Aperçu: no flag at all, or --test without --send.
  if (!SEND) {
    console.log(`${targets.length} destinataire(s) :\n`);
    for (const t of targets) {
      const ok = EMAIL_RE.test(t.to);
      console.log(`${ok ? '✔' : '✘'} ${t.key.padEnd(15)} → ${t.to.padEnd(34)} ${t.subject}`);
    }
    const bad = targets.filter((t) => !EMAIL_RE.test(t.to));
    if (bad.length) console.log(`\n✘ ${bad.length} adresse(s) invalide(s), qui seraient sautées.`);
    console.log('\nAucun envoi. Envoi réel : --send --confirm');
    if (!TEST_TO) console.log('Essai à soi-même : --test team@zaino-ai.com --only <clé> --send --confirm');
    return;
  }

  if (!CONFIRM) {
    console.error("Refus : --send exige --confirm. Rien n'a été envoyé.");
    process.exit(2);
  }

  // --test routes the first target to the test address instead of its own.
  const queue = TEST_TO
    ? targets.slice(0, 1).map((t) => ({ ...t, to: TEST_TO }))
    : targets;

  let sent = 0;
  let skipped = 0;
  const results: { key: string; to: string; id: string | null }[] = [];

  for (const t of queue) {
    if (!EMAIL_RE.test(t.to)) {
      console.log(`—  ${t.key.padEnd(15)} ignoré (adresse invalide : ${t.to})`);
      skipped++;
      continue;
    }
    try {
      const r = await sendEmail({
        to: t.to,
        subject: t.subject,
        text: renderSponsorText(t),
        html: renderSponsorHtml(t),
        attachments: logoAttachments(),
        replyTo: REPLY_TO,
      });
      console.log(`✔  ${t.key.padEnd(15)} → ${t.to.padEnd(34)} (id ${r.id ?? 'n/a'})`);
      results.push({ key: t.key, to: t.to, id: r.id });
      sent++;
    } catch (e) {
      console.error(`✘  ${t.key.padEnd(15)} → ${t.to.padEnd(34)} ${e instanceof Error ? e.message : e}`);
    }
    if (DELAY_MS > 0) await new Promise((r) => setTimeout(r, DELAY_MS));
  }

  console.log(`\nTerminé : ${sent} envoyé(s), ${skipped} ignoré(s).`);
  if (results.length) {
    console.log('\nAcceptés par le serveur (pas encore « livrés » — les bounces arrivent après) :');
    for (const r of results) console.log(`  ${r.key.padEnd(15)} ${r.to.padEnd(34)} ${r.id ?? 'n/a'}`);
  }
}

await main();
