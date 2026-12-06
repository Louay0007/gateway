#!/usr/bin/env node
/**
 * send-ieee — envoi réel des 51 brouillons IEEE Student Branch.
 *
 * Lit la même liste que save-ieee-drafts.ts et le même gabarit, puis envoie
 * par la pile du produit (SMTP + logo CID).
 *
 *   # 1. vérifier qui recevrait quoi, sans rien envoyer
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/send-ieee.ts
 *
 *   # 2. s'envoyer un exemplaire à soi-même
 *   ... scripts/send-ieee.ts --test team@zaino-ai.com --send --confirm
 *
 *   # 3. envoyer, en reprenant là où l'exécution précédente s'est arrêtée
 *   ... scripts/send-ieee.ts --send --confirm
 *
 * REPRISE. L'état est écrit dans portal/.ieee-send-state.json après CHAQUE
 * message accepté. Relancer la commande reprend au destinataire suivant :
 * jamais deux fois le même, jamais un envoi perdu. Le fichier vit dans le
 * dépôt et est ignoré par git (il nomme des destinataires, pas des secrets).
 *
 * LA LIMITE DU FOURNISSEUR. Private Email refuse au-delà d'un certain nombre
 * de messages par expéditeur et par heure (« 554 5.7.1 … too many messages
 * from sender in last 60 minutes »). Ce script s'arrête proprement à la
 * première réponse de ce type et dit combien restent : relancé plus tard, il
 * continue. C'est pour cela qu'il est idempotent plutôt qu'optimiste.
 *
 * CE QU'IL NE FAIT PAS. Il n'archive rien dans `Sent` — SMTP ne garde aucune
 * copie, et un SECOND travail IMAP le ferait. La preuve d'envoi est le
 * Message-ID rendu par le serveur, consigné dans le fichier d'état.
 */

import './env.mjs';
import './env-root.mjs';

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { logoAttachments } from '@/lib/email/layout';
import { sendEmail } from '@/lib/email';
import { renderIeeeHtml, renderIeeeText, ieeeSubject, type Branch } from './lib/ieee-targets';

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
};
const flag = (n: string): boolean => process.argv.includes(`--${n}`);

const SEND = flag('send');
const CONFIRM = flag('confirm');
const TEST_TO = arg('test');
const RESET = flag('reset');
const DELAY_MS = Number(arg('delay') ?? 8000);
const REPLY_TO = process.env.REPLY_TO ?? 'team@zaino-ai.com';

const DATA = join(process.cwd(), 'scripts/ieee-branches.json');
const STATE = join(process.cwd(), '.ieee-send-state.json');

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

type SendState = {
  sent: { to: string; branch: string; id: string | null; at: string }[];
  failed: { to: string; branch: string; error: string; at: string }[];
};

function loadState(): SendState {
  if (RESET || !existsSync(STATE)) return { sent: [], failed: [] };
  try {
    return JSON.parse(readFileSync(STATE, 'utf8')) as SendState;
  } catch {
    return { sent: [], failed: [] };
  }
}

function saveState(s: SendState): void {
  writeFileSync(STATE, JSON.stringify(s, null, 2), 'utf8');
}

/**
 * Two kinds of failure, two responses.
 *
 * QUOTA — the provider's hourly ceiling. Retrying is pointless and makes it
 * worse, so the pass stops and the next run resumes.
 *
 * NETWORK — ENETUNREACH, connection timeout, "greeting never received". These
 * are the local machine's link dropping, not the provider refusing, and the
 * second pass recorded 23 of them in a row while every port answered fine
 * afterwards. Retrying in place costs seconds and keeps an address from
 * waiting a whole hour for a blip.
 */
const RATE_LIMITED = /too many messages|5\.7\.1.*message/i;
const NETWORK_ERROR = /ENETUNREACH|ETIMEDOUT|ECONNRESET|ECONNREFUSED|greeting|timeout|socket/i;

async function sendWithRetry(b: Branch, logo: ReturnType<typeof logoAttachments>, replyTo: string, attempts = 3) {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await sendEmail({
        to: b.to,
        subject: ieeeSubject(b),
        text: renderIeeeText(b),
        html: renderIeeeHtml(b),
        attachments: logo,
        replyTo,
      });
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (RATE_LIMITED.test(msg) || !NETWORK_ERROR.test(msg) || i === attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
    }
  }
  throw lastErr;
}

async function main(): Promise<void> {
  const all = JSON.parse(readFileSync(DATA, 'utf8')) as Branch[];
  const state = loadState();
  const alreadySent = new Set(state.sent.map((r) => r.to.toLowerCase()));
  const pending = all.filter((b) => !alreadySent.has(b.to.toLowerCase()));

  if (!SEND) {
    console.log(`Branches : ${all.length} | déjà envoyés : ${alreadySent.size} | restants : ${pending.length}\n`);
    for (const b of pending) {
      const ok = EMAIL_RE.test(b.to);
      console.log(`${ok ? '✔' : '✘'} ${b.branch.slice(0, 46).padEnd(46)} → ${b.to}`);
    }
    if (state.failed.length) {
      console.log(`\nÉchecs précédents (${state.failed.length}) — ils seront réessayés :`);
      for (const f of state.failed) console.log(`  ${f.to} — ${f.error.slice(0, 70)}`);
    }
    console.log('\nAucun envoi. Envoi réel : --send --confirm');
    return;
  }

  if (!CONFIRM) {
    console.error("Refus : --send exige --confirm. Rien n'a été envoyé.");
    process.exit(2);
  }

  const queue = TEST_TO ? pending.slice(0, 1).map((b) => ({ ...b, to: TEST_TO })) : pending;
  if (!queue.length) {
    console.log('Rien à envoyer : tous les brouillons IEEE sont déjà partis.');
    return;
  }

  const logo = logoAttachments();
  let sentNow = 0;
  let stoppedOnLimit = false;

  for (const b of queue) {
    if (!EMAIL_RE.test(b.to)) {
      console.log(`—  ${b.to} ignoré (adresse invalide)`);
      continue;
    }
    try {
      const r = await sendWithRetry(b, logo, REPLY_TO);
      state.sent.push({ to: b.to.toLowerCase(), branch: b.branch, id: r.id, at: new Date().toISOString() });
      state.failed = state.failed.filter((f) => f.to.toLowerCase() !== b.to.toLowerCase());
      saveState(state);
      sentNow++;
      console.log(`✔  ${b.branch.slice(0, 44).padEnd(44)} → ${b.to.padEnd(38)} ${r.id ?? ''}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      state.failed.push({ to: b.to.toLowerCase(), branch: b.branch, error: msg, at: new Date().toISOString() });
      saveState(state);
      console.log(`✘  ${b.branch.slice(0, 44).padEnd(44)} → ${b.to.padEnd(38)} ${msg.slice(0, 80)}`);
      if (RATE_LIMITED.test(msg)) {
        stoppedOnLimit = true;
        break;
      }
    }
    if (DELAY_MS > 0) await new Promise((r) => setTimeout(r, DELAY_MS));
  }

  const remaining = all.length - state.sent.length;
  console.log(`\nEnvoyés dans cette passe : ${sentNow} | total envoyés : ${state.sent.length}/${all.length} | restants : ${remaining}`);
  if (stoppedOnLimit) {
    console.log('\nLe fournisseur a refusé au-delà de sa limite horaire. Relancez la même commande');
    console.log('dans une heure : elle reprend au destinataire suivant, sans renvoyer les précédents.');
  }
  if (state.failed.length) {
    console.log(`\n${state.failed.length} échec(s) consigné(s) — ils seront réessayés au prochain lancement.`);
  }
}

await main();
