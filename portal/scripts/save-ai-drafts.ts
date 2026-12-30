#!/usr/bin/env node
/**
 * save-ai-drafts — dépose un brouillon par société IA tunisienne dans Drafts.
 *
 * Chaque message porte une accroche qui parle de CE QU'ILS FONT (pas un
 * copier-coller générique), et le même template court : une clé, quatre
 * paliers, facturé en dinars. Aucun envoi — le script écrit dans Drafts avec
 * X-Unsent: 1 ; l'envoi reste à la main dans le client mail.
 *
 *   node --experimental-transform-types --import ./scripts/register-ts-resolve.mjs \
 *        scripts/save-ai-drafts.ts --dry-run          # rend, n'écrit rien
 *   ... scripts/save-ai-drafts.ts --only addvocate   # une seule
 *   ... scripts/save-ai-drafts.ts                    # toutes
 *
 * Liste source : outreach/AI-COMPANIES-TUNISIE-2026.md (e-mails moissonnés
 * sur les sites officiels + MX vérifié le 2026-12-15).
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
  /** Ce qu'ils font, en une phrase — montre qu'on a regardé leur produit. */
  accroche: string;
  to: string;
  subject: string;
}

const TARGETS: Target[] = [
  {
    key: 'addvocate',
    societe: 'Addvocate.AI',
    greeting: 'Bonjour Ridha,',
    accroche:
      "Addvocate.AI outille la vente B2B avec un CRM actif plutôt qu'un dépôt de données : ce qui vous coûte cher, c'est probablement le volume d'appels aux modèles derrière vos résumés et nudges — et c'est exactement là qu'une passerelle qui facture au prompt réussi tient tout seul.",
    to: 'contact@addvocate.ai',
    subject: 'Zaino AI — une clé pour vos modèles, facturée en dinars',
  },
  {
    key: 'wattnow',
    societe: 'Wattnow',
    greeting: 'Bonjour Issam,',
    accroche:
      "Wattnow transforme les mesures de vos capteurs en prévisions et en alertes de maintenance : convertir ces séries en récits exploitables par un LLM est un cas d'usage naturel — et c'est le genre de charge où compter les prompts plutôt que les tokens change la facture.",
    to: 'contact@wattnow.io',
    subject: 'De la mesure à la décision — une passerelle LLM pour Wattnow',
  },
  {
    key: 'medcity',
    societe: 'MedCity',
    greeting: 'Bonjour,',
    accroche:
      "Votre planning prédictif et votre triage IA tournent dans des cliniques tunisiennes : un accès aux modèles facturé en dinars, hébergé localement, et dont le journal ne conserve jamais le contenu des requêtes — c'est la brique qui manque le plus souvent quand on équipe des dossiers patients.",
    to: 'contact@medcity.tn',
    subject: 'Zaino AI — modèles de langage facturés en dinars, sans journal du contenu',
  },
  {
    key: 'kamioun',
    societe: 'Kamioun',
    greeting: 'Bonjour Fares,',
    accroche:
      "Kamioun prévoit la demande des hanouts à partir de l'historique, de la météo et des événements locaux : traduire ces prévisions en recommandations lisibles pour le commerçant, c'est un usage LLM direct — et vos volumes ne demandent pas une facture en dollars.",
    to: 'contact@kamioun.tn',
    subject: 'Prévisions + LLM, une seule clé — Zaino AI',
  },
  {
    key: 'oorb',
    societe: 'OORB',
    greeting: 'Bonjour,',
    accroche:
      "OORB Studio met ROS2 dans le navigateur et prépare la génération de code de nœuds par IA : chaque suggestion de code sur une base d'exemples coûte un ou plusieurs appels à un modèle — une passerelle avec un prompt par message réussi est faite pour ce rythme.",
    to: 'contact@oorb.io',
    subject: 'Zaino AI — une clé API pour OORB Studio, facturée en dinars',
  },
  {
    key: 'enova',
    societe: 'Enova Robotics',
    greeting: 'Bonjour,',
    accroche:
      "Enova conçoit et fabrique ses robots de sécurité de bout en bout, perception embarquée comprise : au moment où vous ajoutez du dialogue ou du résumé d'incident, une passerelle compatible OpenAI et Anthropic vous évite de câbler quatre fournisseurs.",
    to: 'contact@enovarobotics.com',
    subject: 'Une clé pour l’IA conversationnelle d’Enova — Zaino AI',
  },
  {
    key: 'robocare',
    societe: 'RoboCare',
    greeting: 'Bonjour,',
    accroche:
      "RoboCare applique l'IA et la robotique à l'agriculture : dès qu'il s'agit de résumer une parcelle ou de dialoguer avec un agriculteur, le coût par appel compte — et chez nous, un retry ou un outil intermédiaire ne consomme aucun prompt.",
    to: 'contact@robocare.tn',
    subject: 'Zaino AI — IA facturée au prompt réussi',
  },
  {
    key: 'deepera',
    societe: 'Deepera.AI',
    greeting: 'Bonjour,',
    accroche:
      "Deepera croise photonique et intelligence artificielle : entre les modèles de vision et les modèles de langage qui présentent les résultats, une passerelle unique qui parle OpenAI et Anthropic évite d'intégrer chaque fournisseur séparément.",
    to: 'info@deepera.ai',
    subject: 'Zaino AI — un seul endpoint pour vos modèles de langage',
  },
  {
    key: 'kled',
    societe: 'Kled',
    greeting: 'Bonjour,',
    accroche:
      "Kled construit un marché de données humaines pour l'IA, avec 500 000+ contributeurs dans 100 pays : tout ce qui relate ou nettoie ces contributions passe par des appels modèles, et une clé unique facturée en dinars simplifie la ligne.",
    to: 'team@kled.ai',
    subject: 'Zaino AI — une clé pour vos modèles, facturée en dinars',
  },
  {
    key: 'satoripop',
    societe: 'Satoripop',
    greeting: 'Bonjour,',
    accroche:
      "Satoripop livre du produit digital avec une pratique IA (chatbots, ML) pour ses clients : une passerelle compatible OpenAI et Anthropic vous donne un fournisseur local unique à proposer, avec une marge revendeur possible sur chaque projet.",
    to: 'hello@satoripop.com',
    subject: 'Une brique IA pour vos projets clients — Zaino AI',
  },
  {
    key: 'exypnos',
    societe: 'Exypnos',
    greeting: 'Bonjour,',
    accroche:
      "Exypnos développe des agents et des chatbots branchés sur les données de ses clients : votre offre suppose un accès bon marché et prévisible aux modèles — c'est précisément ce que vend Zaino, en dinars et au prompt réussi.",
    to: 'contact@exypnos.dev',
    subject: 'Des modèles au prompt réussi pour vos agents — Zaino AI',
  },
  {
    key: 'agenceia',
    societe: 'AgenceIA',
    greeting: 'Bonjour,',
    accroche:
      "AgenceIA met des chatbots et de l'automatisation IA entre les mains des entreprises tunisiennes : une clé unique, en dinars, compatible OpenAI et Anthropic, vous simplifie la facturation et vous ouvre une marge revendeur sur chaque client.",
    to: 'contact@yepboost.com',
    subject: 'Une clé IA pour vos clients — Zaino AI',
  },
  {
    key: 'olindias',
    societe: 'Olindias',
    greeting: 'Bonjour,',
    accroche:
      "Olindias combine IA, data et développement logiciel pour ses clients : à côté des modèles sur étagère, une passerelle locale qui facture au prompt réussi — et qui ne garde jamais le contenu — est un argument que vos clients tunisiens comprennent.",
    to: 'sales@olindias.com',
    subject: 'Zaino AI — modèles de langage facturés en dinars',
  },
  {
    key: 'flexiblesoft',
    societe: 'Flexible Soft',
    greeting: 'Bonjour,',
    accroche:
      "Flexible Soft développe logiciels et solutions IA : proposer à vos clients un fournisseur tunisien unique pour les modèles de langage — compatible OpenAI et Anthropic, facturé en dinars — réduit le nombre d'intégrations à maintenir.",
    to: 'info@sofflex.com',
    subject: 'Une brique IA locale pour vos clients — Zaino AI',
  },
  {
    key: 'navinspire',
    societe: 'Navinspire IA',
    greeting: 'Bonjour,',
    accroche:
      "Navinspire construit des chatbots et des solutions IA : une passerelle qui expose quatre paliers de modèles derrière une seule clé, en dinars, vous laisse vous concentrer sur la conversation et l'intégration plutôt que sur les contrats fournisseurs.",
    to: 'contact@navinspire.com',
    subject: 'Chatbots : une clé au lieu de quatre fournisseurs — Zaino AI',
  },
  {
    key: 'symloop',
    societe: 'Symloop',
    greeting: 'Bonjour,',
    accroche:
      "Symloop déploie du chatbot et du machine learning pour ses clients : une passerelle LLM facturée en dinars, compatible OpenAI et Anthropic, se branche en changeant deux lignes de configuration dans vos intégrations existantes.",
    to: 'contact@symloop.com',
    subject: 'Zaino AI — une clé pour vos modèles, facturée en dinars',
  },
  {
    key: 'push2commit',
    societe: 'push2commit',
    greeting: 'Bonjour,',
    accroche:
      "push2commit développe et intègre de l'IA : une clé unique pour les quatre paliers de modèles, en dinars, avec un prompt qui ne compte qu'à l'inférence réussie — c'est fait pour les projets que vous livrez à vos clients.",
    to: 'contact@push2commit.com',
    subject: 'Zaino AI — modèles de langage facturés en dinars',
  },
  {
    key: 'steps',
    societe: 'STEPS',
    greeting: 'Bonjour,',
    accroche:
      "STEPS construit plateformes digitales et ingénierie IA pour ses clients : Zaino met les quatre paliers de modèles derrière une seule clé compatible OpenAI et Anthropic, facturée en dinars — une brique de plus à proposer en fin de projet.",
    to: 'contact@steps.tn',
    subject: 'Une passerelle LLM tunisienne pour vos projets — Zaino AI',
  },
  {
    key: 'wavely',
    societe: 'Wavely',
    greeting: 'Bonjour,',
    accroche:
      "Wavely connecte les objets IoT avec sa propre pile mobile : dès que vous ajoutez du résumé ou de l'assistance par IA au-dessus de ces données, une passerelle unique facturée en dinars — et qui ne conserve pas le contenu — garde l'ensemble souverain.",
    to: 'contact@wavely.io',
    subject: 'Connecter l’IoT à un LLM local — Zaino AI',
  },
  {
    key: 'aethex',
    societe: 'Aethex AI',
    greeting: 'Bonjour,',
    accroche:
      "Aethex AI développe une pile vocale pour les marchés émergents : votre produit dépend d'appels modèles fréquents et courts — une passerelle qui facture au prompt réussi, en dinars, et expose quatre paliers derrière une seule clé, est directement pertinente.",
    to: 'developers@aethexai.com',
    subject: 'Zaino AI — une clé pour votre pile vocale',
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

const TEMPLATE = join(process.cwd(), 'lib/email/templates/ai-company-invite.html');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderHtml(t: Target): string {
  const html = readFileSync(TEMPLATE, 'utf8');
  const out = html
    .replace(/\{\{GREETING\}\}/g, esc(t.greeting))
    .replace(/\{\{ACCROCHE\}\}/g, esc(t.accroche))
    .replace(/\{\{SOCIETE\}\}/g, esc(t.societe));
  const left = out.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus (${t.key}): ${[...new Set(left)].join(', ')}`);
  return out;
}

function renderText(t: Target): string {
  return (
    `${t.greeting}\n\n` +
    `Je suis Louay Rjili, fondateur de Zaino AI (Tunis). Je vous contacte parce que vous construisez de l'IA — et que la partie accès aux modèles est probablement, chez vous, la moins intéressante à gérer.\n\n` +
    `${t.accroche}\n\n` +
    `Ce que Zaino AI apporte :\n` +
    `- Un seul endpoint, quatre paliers (fast, smart, frontier, fable) derrière une seule clé, compatible OpenAI et Anthropic : un SDK, une facture.\n` +
    `- Facturé en dinars : Pro 40 DT / mois (1 000 prompts, 5 clés), Max 70 DT / mois (2 000 prompts, 10 clés, tous les modèles).\n` +
    `- Un prompt = un message envoyé. Un tool call, un retry, une conversation rejouée ne consomment rien. Seule une inférence réussie compte. Le journal garde les tokens et le coût, jamais le contenu.\n\n` +
    `Et pour aller plus loin : partenariat — marge revendeur, intégration dans votre produit, ou un pool de prompts partagé.\n\n` +
    `Le plus simple pour juger : 30 messages de chat par jour, gratuits, sans carte — ou 3 jours d'essai complet, sans carte non plus. Si la qualité ou la latence ne tient pas pour vos projets, vous me le dites, et c'est l'information la plus utile que vous puissiez me donner.\n\n` +
    `Vous pouvez répondre directement à cet e-mail ; je le lis moi-même. https://zaino-ai.com\n\n` +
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
    mkdirSync('/tmp/zaino-ai-drafts', { recursive: true });
    for (const t of targets) {
      const html = renderHtml(t);
      const f = `/tmp/zaino-ai-drafts/${t.key}.html`;
      writeFileSync(f, html, 'utf8');
      console.log(`✔ ${t.societe.padEnd(18)} → ${t.to.padEnd(30)} ${html.length}o  [${f}]`);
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
    console.log(`✔ brouillon  ${t.societe.padEnd(18)} → ${t.to}`);
  }
  console.log(`\n${targets.length} brouillon(s) dans Drafts. À relire, puis envoyer à la main.`);
}

await main();
