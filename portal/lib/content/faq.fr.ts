/**
 * French FAQ — the same questions and answers as `faq.ts`, in the same order.
 *
 * Kept as a parallel array (not a dictionary of keys) because the FAQ is
 * long-form prose that the page serialises into FAQPage JSON-LD: one item per
 * question, same index, so `faqItemsFor(locale)` can return either array and
 * the structured data always matches what is rendered.
 */
import type { FaqItem } from './faq';

export const FAQ_ITEMS_FR: FaqItem[] = [
  {
    question: 'Qu’est-ce que Zaino AI ?',
    answer:
      'Zaino AI est une passerelle LLM pour les développeurs et les équipes en Tunisie et au-delà. Vous pouvez discuter gratuitement avec le produit, ou prendre une clé API avec une enveloppe mensuelle de prompts, en parlant nativement les formats d’API OpenAI et Anthropic pour que vos outils existants fonctionnent sans changement. Les tarifs sont prévisibles, en dinars avec une référence en dollars, et chaque forfait payant est convenu sur WhatsApp.',
  },
  {
    question: 'Existe-t-il un forfait gratuit ?',
    answer:
      'Oui. Chaque compte peut discuter 30 messages par jour sur les modèles Fast et Smart, sans carte. Le forfait gratuit n’inclut pas de clés API : celles-ci sont une fonctionnalité payante. Vos 30 messages se réinitialisent à minuit, heure de Tunis. Passer à un forfait supérieur supprime entièrement le plafond quotidien — le chat est illimité sur Pro, Max et Enterprise.',
  },
  {
    question: 'Comment fonctionne la facturation à l’usage ?',
    answer:
      'Chaque forfait payant comprend un nombre de prompts API par mois, utilisables sur n’importe quel modèle couvert par le forfait : 1 000 sur Zaino Pro, 2 000 sur Zaino Max. L’enveloppe ne compte que l’API — les messages que vous envoyez avec une clé API depuis Claude Code, VS Code ou les SDK. Le chat est illimité sur un forfait payant et n’est jamais décompté. Un message envoyé à l’API est un prompt — un appel d’outil, une requête réessayée et une conversation rejouée ne coûtent rien de plus. Les jetons sont mesurés et affichés sur votre tableau de bord pour que vous voyiez ce que le mois nous coûte, mais ils ne vous limitent jamais. Seuls les appels d’inférence réussis comptent ; les échecs ne consomment jamais de prompt.',
  },
  {
    question: 'Que se passe-t-il quand j’ai épuisé mes prompts ?',
    answer:
      'Quand les prompts API du mois sont épuisés, l’API renvoie une erreur claire « plus de prompts pour cette période » jusqu’au renouvellement du forfait ou à votre passage à un forfait supérieur — mais le chat continue de fonctionner, car il est illimité sur un forfait payant. Sur le forfait gratuit, quand les 30 messages du jour sont épuisés, le chat se met en pause jusqu’à minuit, heure de Tunis. Les prompts forment une seule enveloppe partagée, sans plafond par modèle ni plafond journalier à atteindre d’abord.',
  },
  {
    question: 'Qui fournit les modèles derrière Zaino ?',
    answer:
      'Zaino est une passerelle indépendante construite sur des formats d’API compatibles Anthropic et OpenAI. La compatibilité signifie que vos SDK et outils existants fonctionnent sans changement chez nous — elle n’implique aucun partenariat avec ces éditeurs, aucune approbation de leur part ni aucune affiliation, et nous n’en revendiquons aucune. Ce dont nous sommes responsables, c’est la couche que vous touchez réellement : la clé, le quota, le compteur et la facturation.',
  },
  {
    question: 'Quels modèles sont disponibles ?',
    answer:
      'Le forfait gratuit donne accès à Fast et Smart. Zaino Pro ajoute Frontier. Zaino Max ajoute Fable — le modèle d’agent à long horizon — sur la même clé. Ce que le forfait change, c’est les modèles qu’il débloque et le nombre de prompts API qu’il accorde ; chaque modèle auquel vous avez droit est servi à pleine capacité, sans variante bridée ni fenêtre de contexte réduite.',
  },
  {
    question: 'Puis-je changer de forfait ou annuler à tout moment ?',
    answer:
      'Oui. Vous pouvez changer de forfait ou annuler à tout moment depuis votre tableau de bord, sans engagement ni frais cachés. Un changement de forfait prend effet immédiatement pour vos limites ; le prix est réglé à votre prochain renouvellement, nous n’émettons donc jamais de prélèvement surprise en cours de mois. Une annulation en fin de période laisse votre accès actif jusqu’à la fin de cette période.',
  },
  {
    question: 'Mes données sont-elles sécurisées et privées ?',
    answer:
      'Chaque requête est chiffrée de bout en bout en TLS, et nous n’enregistrons ni les prompts ni les réponses : LiteLLM est configuré avec store_prompts_in_spend_logs désactivé, de sorte que le registre de dépenses enregistre les nombres de jetons et le coût, jamais le contenu. Nous n’entraînons rien sur vos données. La politique complète se trouve sur /privacy.',
  },
  {
    question: 'Puis-je me connecter avec Google ou GitHub au lieu d’un mot de passe ?',
    answer:
      'Oui, lorsque ces fournisseurs sont activés sur ce déploiement. Se connecter avec un fournisseur que vous utilisez déjà évite entièrement le mot de passe, et si l’adresse qu’il renvoie a été vérifiée par ce fournisseur, elle est associée à votre compte existant plutôt que d’en créer un second. Rien n’est lié sur une adresse non vérifiée, et une adresse e-mail de fournisseur différente de celle de votre compte ne la remplace jamais. Vous pouvez continuer à utiliser un mot de passe à tout moment — les deux méthodes coexistent et aucune n’est jamais obligatoire.',
  },
  {
    question: 'Pourquoi m’a-t-on demandé de confirmer mon e-mail après une connexion via un fournisseur ?',
    answer:
      'Parce que tous les fournisseurs ne vérifient pas l’adresse qu’ils nous transmettent. GitHub, par exemple, ne vérifie pas les adresses qu’il ne possède pas. Lorsque l’adresse n’a pas été vérifiée par le fournisseur, nous créons le compte mais exigeons notre propre lien de confirmation avant qu’il puisse créer des clés, lancer un paiement, utiliser le chat ou bénéficier d’un essai. C’est délibéré : ces actions coûtent de l’argent réel ou consomment de vrais jetons, et nous ne les dépenserons pas sur une adresse dont personne n’a prouvé qu’elle peut recevoir du courrier.',
  },
];
