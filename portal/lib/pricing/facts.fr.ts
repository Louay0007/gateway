/**
 * French pricing copy — the same plans, rates, comparison rows and FAQ as
 * `facts.ts`, translated. Numbers and codes are shared; only the prose differs.
 * `pricingFor(locale)` in facts.ts picks the right set.
 */
import { CHAT_DAILY_FREE } from './constants';
import type { PlanCode, PlanFacts } from './facts';

export const PLAN_FACTS_FR: PlanFacts[] = [
  {
    code: 'pro',
    name: 'Zaino Pro',
    forWhom: 'Pour le travail qui exige les modèles de raisonnement forts, avec la recherche documentaire intégrée.',
    priceUsdCents: 1600,
    priceTndMillimes: 40000,
    prompts: 1000,
    poolLabel: '1 000 prompts',
    models: ['fast', 'smart', 'frontier'],
    maxKeys: 5,
    headline: 'Fast, Smart et Frontier — 1 000 prompts',
  },
  {
    code: 'max',
    name: 'Zaino Max',
    forWhom: 'Pour les agents et les longues sessions qui ont besoin de tous les modèles, Fable compris.',
    priceUsdCents: 2900,
    priceTndMillimes: 70000,
    prompts: 2000,
    poolLabel: '2 000 prompts',
    models: ['fast', 'smart', 'frontier', 'fable'],
    maxKeys: 10,
    headline: 'Les quatre modèles — 2 000 prompts',
  },
  {
    code: 'unlimited',
    name: 'Zaino Unlimited',
    forWhom: 'Pour un usage quotidien intense — agents, longues sessions et équipes qui épuisent leurs prompts avant la fin du mois.',
    priceUsdCents: 8000,
    priceTndMillimes: 200000,
    priceUsdMaxCents: 13000,
    priceTndMaxMillimes: 325000,
    prompts: null,
    poolLabel: 'Prompts illimités',
    models: ['fast', 'smart', 'frontier', 'fable'],
    maxKeys: 25,
    headline: 'Prompts illimités — les quatre modèles',
  },
  {
    code: 'enterprise',
    name: 'Enterprise',
    forWhom: 'Pour une entreprise qui a besoin d’un contrat, d’une facture et d’un interlocuteur nommé.',
    priceUsdCents: 0,
    priceTndMillimes: 0,
    prompts: null,
    poolLabel: 'Sur mesure',
    models: ['fast', 'smart', 'frontier', 'fable'],
    maxKeys: 100,
    headline: 'Volume sur mesure, sur contrat',
  },
];

export const FREE_TIER_FR: PlanFacts & { dailyMessages: number } = {
  code: 'free',
  name: 'Gratuit',
  forWhom: 'Pour essayer le chat avant de payer.',
  priceUsdCents: 0,
  priceTndMillimes: 0,
  prompts: 0,
  poolLabel: `${CHAT_DAILY_FREE} messages par jour`,
  models: ['fast', 'smart'],
  maxKeys: 0,
  headline: `${CHAT_DAILY_FREE} messages par jour, sans carte`,
  dailyMessages: CHAT_DAILY_FREE,
};

export const FREE_LABEL_FR = 'Forfait gratuit d’abord, sans carte';

export const RATES_FR: { alias: string; input: number; output: number; cacheRead: number; note: string }[] = [
  { alias: 'fast', input: 1.0, output: 5.0, cacheRead: 0.1, note: 'le moins cher, fort volume' },
  { alias: 'smart', input: 3.0, output: 15.0, cacheRead: 0.3, note: 'le choix par défaut du quotidien' },
  { alias: 'frontier', input: 15.0, output: 75.0, cacheRead: 1.5, note: 'raisonnement le plus profond' },
  { alias: 'fable', input: 15.0, output: 75.0, cacheRead: 1.5, note: 'agents à long horizon' },
];

export const COMPARISON_FR: {
  group: string;
  rows: { label: string; values: Record<PlanCode, string>; free?: string }[];
}[] = [
  {
    group: 'Consommation',
    rows: [
      {
        label: 'Chat',
        values: { pro: 'Illimité', max: 'Illimité', unlimited: 'Illimité', enterprise: 'Illimité' },
        free: `${CHAT_DAILY_FREE} par jour`,
      },
      {
        label: 'Prompts API par mois',
        values: { pro: '1 000', max: '2 000', unlimited: 'Illimité', enterprise: 'Sur mesure' },
        free: '—',
      },
      {
        label: 'Un prompt, c’est',
        values: { pro: '1 message', max: '1 message', unlimited: '1 message', enterprise: '1 message' },
        free: '—',
      },
      {
        label: 'Compte les appels d’outils et les relances',
        values: { pro: 'Non', max: 'Non', unlimited: 'Non', enterprise: 'Non' },
        free: '—',
      },
      {
        label: 'Réinitialisation',
        values: { pro: 'Mensuelle', max: 'Mensuelle', unlimited: 'Mensuelle', enterprise: 'Mensuelle' },
        free: 'Quotidienne, à minuit',
      },
      {
        label: 'Requêtes échouées facturées',
        values: { pro: 'Jamais', max: 'Jamais', unlimited: 'Jamais', enterprise: 'Jamais' },
        free: 'Jamais',
      },
    ],
  },
  {
    group: 'Modèles',
    rows: [
      { label: 'Fast', values: { pro: 'Oui', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Smart', values: { pro: 'Oui', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Frontier', values: { pro: 'Oui', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Fable', values: { pro: '—', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Embeddings', values: { pro: 'Oui', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Rerank', values: { pro: 'Oui', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Fenêtre de contexte', values: { pro: '1M', max: '1M', unlimited: '1M', enterprise: '1M' } },
      { label: 'Sortie maximale', values: { pro: '64k', max: '64k', unlimited: '64k', enterprise: '64k' } },
    ],
  },
  {
    group: 'Compte',
    rows: [
      {
        label: 'Clés API',
        values: { pro: '5', max: '10', unlimited: '25', enterprise: '100' },
        free: '—',
      },
      { label: 'Support prioritaire', values: { pro: 'Oui', max: 'Oui', unlimited: 'Oui', enterprise: 'Oui' } },
      { label: 'Interlocuteur nommé', values: { pro: '—', max: '—', unlimited: '—', enterprise: 'Oui' } },
    ],
  },
  {
    group: 'Paiement',
    rows: [
      {
        label: 'Paiement',
        values: { pro: 'WhatsApp', max: 'WhatsApp', unlimited: 'WhatsApp', enterprise: 'Facturé' },
      },
      {
        label: 'Virement ou facture',
        values: { pro: 'Sur arrangement', max: 'Sur arrangement', unlimited: 'Sur arrangement', enterprise: 'Oui' },
      },
    ],
  },
];

export const PRICING_FAQ_FR: { q: string; a: string }[] = [
  {
    q: 'Existe-t-il un forfait gratuit ?',
    a: `Oui. Chaque compte peut discuter ${CHAT_DAILY_FREE} messages par jour sur les modèles Fast et Smart, sans carte. Le forfait gratuit n’a pas de clés API et pas d’accès aux modèles Frontier ou Fable — ce sont ce que les forfaits payants ajoutent. Vos ${CHAT_DAILY_FREE} messages se réinitialisent à minuit, heure de Tunis.`,
  },
  {
    q: 'Puis-je discuter autant que je veux sur un forfait payant ?',
    a: 'Oui. Sur Pro, Max, Unlimited et Enterprise, le chat est illimité — le nombre de messages que vous envoyez n’est pas décompté. L’enveloppe fixe de prompts par mois ne compte que l’usage de l’API : les appels que vous faites avec une clé API depuis Claude Code, VS Code ou les SDK. Vous ne pouvez donc jamais perdre le chat parce que vous avez dépensé vos prompts API, ni perdre l’API parce que vous avez beaucoup discuté.',
  },
  {
    q: 'Qu’est-ce qu’un prompt ?',
    a: 'Sur l’API, un prompt est un message que vous envoyez au modèle — pas une requête, pas un appel d’outil, pas une nouvelle tentative. Si vous tapez une question dans Claude Code et que l’agent fait vingt appels d’outils pour y répondre, cela reste un prompt. Une requête réessayée est aussi un prompt : nous comptons le message, pas le trafic. Les messages de chat ne sont pas décomptés de cette enveloppe du tout.',
  },
  {
    q: 'Les appels d’outils ou les relances coûtent-ils des prompts ?',
    a: 'Non. Le compteur parcourt la conversation et compte les messages que vous avez écrits, un aller-retour d’outil et une requête renvoyée comptent donc zéro. Votre facture suit votre travail, pas notre plomberie.',
  },
  {
    q: 'Les requêtes échouées sont-elles facturées ?',
    a: 'Non. Un délai dépassé, un 429 ou une requête refusée ne consomme jamais de prompt.',
  },
  {
    q: 'Que se passe-t-il quand j’ai épuisé mon enveloppe ?',
    a: `Deux compteurs, deux réponses. Quand les prompts API du mois sont épuisés, l’API se met en pause jusqu’à la réinitialisation de la période — mais le chat continue de fonctionner, car il est illimité sur un forfait payant. Sur le forfait gratuit, quand les ${CHAT_DAILY_FREE} messages du jour sont épuisés, le chat se met en pause jusqu’à minuit, heure de Tunis. Dans les deux cas, un passage à un forfait supérieur prend effet immédiatement, et le tableau de bord montre ce qu’il reste et quand cela se réinitialise.`,
  },
  {
    q: 'Puis-je acheter des prompts supplémentaires sans attendre le mois prochain ?',
    a: 'Oui — au fil de l’eau. Écrivez-nous sur WhatsApp et achetez un pack de 100, 250, 500 ou 1 000 prompts supplémentaires. Les packs coûtent plus cher au prompt que le forfait (6 DT pour 100, 13 DT pour 250, 24 DT pour 500, 44 DT pour 1 000), et ils durent jusqu’à la fin de la période en cours. Le forfait reste le meilleur plan pour un mois complet ; un pack sert au mois qui s’est épuisé tôt.',
  },
  {
    q: 'Quelle est la différence entre Zaino Pro, Max et Unlimited ?',
    a: 'Pro, c’est 1 000 prompts sur Fast, Smart et Frontier pour 40 DT. Max, c’est 2 000 prompts et ajoute Fable, le modèle d’agent à long horizon, plus de clés, pour 70 DT. Unlimited supprime la limite mensuelle — tous les modèles, 25 clés, 80–130 $ par mois (200–325 DT). Tout le reste — les formats d’API, le compteur, la facture — est identique.',
  },
  {
    q: 'Pourquoi un prompt Frontier coûte-t-il autant qu’un prompt Fast ?',
    a: 'Parce que vous avez acheté des prompts, pas des jetons. Nous absorbons la différence entre les moteurs : un message Frontier nous coûte environ quinze fois ce que coûte un message Fast, les forfaits sont donc tarifés pour le haut de gamme et un mois riche en Fast arrange tout le monde.',
  },
  {
    q: 'Quel forfait choisir ?',
    a: 'Frontier avec recherche documentaire, à 1 000 prompts : Zaino Pro à 40 DT. Tous les modèles, Fable compris, plus de clés : Zaino Max à 70 DT. Aucune limite mensuelle : Zaino Unlimited à 80–130 $ par mois. Contrat, facture et interlocuteur nommé : Enterprise, qui est chiffré plutôt que listé.',
  },
  {
    q: 'Comment payer depuis la Tunisie ?',
    a: 'Écrivez-nous sur WhatsApp, nous convenons du forfait, encaissons le paiement puis l’activons manuellement. Les prix en dinars sont indiqués à côté du prix en dollars, et aucun des deux n’est dérivé d’un taux flottant.',
  },
  {
    q: 'Comment payer un forfait ?',
    a: 'Écrivez-nous sur WhatsApp, nous convenons du forfait, encaissons le paiement et l’activons manuellement. Enterprise est facturé sur contrat.',
  },
  {
    q: 'Proposez-vous une facturation annuelle ou une facture d’entreprise ?',
    a: 'Le mensuel est ce que le produit facture aujourd’hui. Pour une facture d’entreprise avec vos coordonnées, ou un arrangement annuel, écrivez-nous — Enterprise existe exactement pour cette conversation.',
  },
];
