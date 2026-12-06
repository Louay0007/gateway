/**
 * Les Student Branches IEEE, et le rendu de leur message.
 *
 * Extrait de save-ieee-drafts.ts pour que le script qui DÉPOSE et celui qui
 * ENVOIE lisent la même liste et le même gabarit. Deux copies du même
 * destinataire, c'est deux occasions de diverger.
 *
 * Les termes commerciaux (remise, bonus, code d'évaluation) sont ici et non
 * dans le gabarit : un chiffre promis doit se modifier à un seul endroit.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Branch {
  branch: string;
  chair: string;
  greeting: string;
  to: string;
}

/** Arrêtés avec le fondateur le 2026-12-05. */
export const DISCOUNT = '40 % de remise';
export const BONUS_EVERY = '5';
export const BONUS = 'Un mois de Pro offert à votre branche';
/** Le code partenaire existant (migrations 0047/0048/0049). */
export const TRIAL_CODE = 'ZAINO-PARTNER-3D';
export const TRIAL_DAYS = '3';

const TEMPLATE = join(process.cwd(), 'lib/email/templates/ieee-branch.html');

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const ieeeSubject = (b: Branch): string =>
  `Zaino AI × ${b.branch} — 40 % pour vos membres`;

export function renderIeeeHtml(b: Branch): string {
  const out = readFileSync(TEMPLATE, 'utf8')
    .replace(/\{\{GREETING\}\}/g, esc(b.greeting))
    .replace(/\{\{BRANCH\}\}/g, esc(b.branch))
    .replace(/\{\{DISCOUNT\}\}/g, esc(DISCOUNT))
    .replace(/\{\{BONUS_EVERY\}\}/g, esc(BONUS_EVERY))
    .replace(/\{\{BONUS\}\}/g, esc(BONUS))
    .replace(/\{\{TRIAL_CODE\}\}/g, esc(TRIAL_CODE))
    .replace(/\{\{TRIAL_DAYS\}\}/g, esc(TRIAL_DAYS));
  const left = out.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus (${b.branch}): ${[...new Set(left)].join(', ')}`);
  return out;
}

export function renderIeeeText(b: Branch): string {
  return (
    `${b.greeting}\n\n` +
    `Je suis Louay Rjili, fondateur de Zaino AI, une passerelle qui donne accès aux meilleurs modèles d'IA derrière une seule clé API — compatible OpenAI et Anthropic, sans changer une ligne de leur code. Le service tourne en production.\n\n` +
    `J'écris au Student Branch de ${b.branch} parce que vos membres sont exactement ceux pour qui nous construisons : des étudiants en ingénierie qui écrivent du code tous les jours, et qui n'ont pas les moyens de payer l'IA au tarif des entreprises.\n\n` +
    `Je vous propose un partenariat simple, avec deux avantages concrets et aucun engagement de votre côté.\n\n` +
    `Les deux avantages :\n` +
    `1. ${DISCOUNT} sur tous les plans, pour chaque membre de votre branche qui s'abonne. Le tarif s'applique à toutes les offres, de l'entrée de gamme au plan entreprise, et reste valable tant que le partenariat tient.\n` +
    `2. ${BONUS} : chaque fois que ${BONUS_EVERY} abonnements payants sont souscrits par vos membres, le Student Branch reçoit un compte Pro d'un mois, à votre nom. C'est un accès complet, sans contrepartie.\n\n` +
    `Pour que vos membres puissent juger avant de s'engager, voici un code d'évaluation valable ${TRIAL_DAYS} jours, sans carte bancaire et sans condition :\n\n` +
    `    ${TRIAL_CODE}\n\n` +
    `Le code se saisit sur zaino-ai.com, après création d'un compte gratuit. Il peut être partagé aux membres de votre branche.\n\n` +
    `Concrètement, ce que vos membres y trouvent : les modèles de raisonnement les plus forts, un accès compatible avec Claude Code, Codex et VS Code sans configuration, un contexte d'un million de jetons, et une extension pour travailler directement dans leur éditeur. Le tout tient sur une seule clé.\n\n` +
    `Pour activer le partenariat, il me suffit de votre accord et de la liste des membres abonnés — un mail suffit, et je m'occupe des tarifs et des comptes. Je peux aussi intervenir lors d'une réunion de branche, en français ou en anglais, pour présenter l'API et répondre aux questions techniques.\n\n` +
    `Si vous souhaitez en parler, répondez simplement à ce message : il arrive à toute l'équipe.\n\n` +
    `Bien à vous,\nLouay Rjili\nFondateur, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`
  );
}
