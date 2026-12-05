/**
 * Les cibles de la vague « parrainage », et le rendu de leur message.
 *
 * Extrait de save-sponsor-drafts.ts pour que le script qui DÉPOSE et celui
 * qui ENVOIE lisent le même tableau : un envoi n'a plus de copie propre des
 * destinataires, donc plus de dérive possible entre ce qui a été relu dans
 * Drafts et ce qui part réellement.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Target {
  key: string;
  org: string;
  greeting: string;
  /** Pourquoi cette organisation-là, en deux phrases concrètes. */
  accroche: string;
  /** Le programme exact auquel on demande une place. */
  programmeAsk: string;
  /** Ce que Zaino apporte, une ligne par item. */
  offer: string[];
  closing: string;
  to: string;
  subject: string;
}

export const SPONSOR_TARGETS: Target[] = [
  // ── Tunisie : écoles privées ───────────────────────────────────────
  {
    key: 'esprit',
    org: 'ESPRIT',
    greeting: 'Bonjour,',
    accroche:
      "Vous organisez plusieurs hackathons par an — Marateck, C-ool Algo Rhythm, Data Science Day — et vos étudiants codent déjà avec des clés API. C'est exactement le public pour qui Zaino existe : des développeurs tunisiens qui n'ont pas de carte bancaire en devises.",
    programmeAsk:
      "une place de partenaire technique sur votre prochain hackathon, et un accès gratuit pour les équipes participantes pendant l'événement.",
    offer: [
      'Des clés API gratuites pour chaque équipe du hackathon, avec un quota de tokens couvert par nous — aucune facturation, aucune carte bancaire demandée à un étudiant.',
      'Une démo technique de trente minutes pour vos clubs (Esprit-Dev, ESPRIT Futura) : appeler un modèle, streamer une réponse, ce qu’est un agent.',
      'Un canal de support pendant l’événement, tenu par moi, sur le Discord ou le Slack que vous utilisez déjà.',
      'Un retour écrit après l’événement : ce que les équipes ont construit et ce qui a bloqué — utile pour vos rapports d’accréditation.',
    ],
    closing:
      "Dites-moi quelle édition et quel format, et je vous envoie les clés et le visuel de votre côté avant la date limite de remise des supports.",
    to: 'contact@esprit.tn',
    subject: 'Zaino AI × ESPRIT — partenaire technique pour vos hackathons',
  },
  {
    key: 'sesame',
    org: 'Université SESAME',
    greeting: 'Bonjour,',
    accroche:
      "SESAME affiche l'IA comme compétence transversale dans ses quatre voies, et vos partenaires professionnels sont déjà des banques et des éditeurs. Un outil d'IA concret, avec de vrais quotas, manque encore entre le cours et le stage.",
    programmeAsk:
      "un accès gratuit pour vos étudiants en cycle ingénieur, et une place de partenaire sur votre prochaine journée entreprise ou hackathon.",
    offer: [
      'Des clés API gratuites pour les étudiants de la filière IT pendant un semestre, quota couvert par nous.',
      'Une intervention en cours ou en atelier sur ce qu’est réellement une passerelle LLM : routage, quotas, coût par appel.',
      'Le même accès pour vos enseignants, pour qu’ils construisent leurs propres exercices sans dépendre d’un fournisseur étranger.',
      'Un retour écrit à la fin du semestre, utilisable dans vos dossiers d’accréditation.',
    ],
    closing:
      "Si le format vous convient, dites-moi le nombre d'étudiants et la date de début — je prépare les clés.",
    to: 'admission@sesame.com.tn',
    subject: 'Zaino AI × SESAME — accès IA gratuit pour vos étudiants',
  },
  {
    key: 'ucg',
    org: 'Université Centrale',
    greeting: 'Bonjour,',
    accroche:
      "Vous signez des conventions de partenariat avec des entreprises tunisiennes pour l'employabilité de vos diplômés — Tunisie TradeNet, le RNE. Zaino est une startup tunisienne qui peut apporter l'IA à cette liste, sans facture.",
    programmeAsk:
      "une convention de partenariat, ou à défaut une place sur votre salon de l'emploi et un accès pour vos étudiants en informatique.",
    offer: [
      'Des clés API gratuites pour vos étudiants en informatique et en management, quota couvert par nous.',
      'Une démonstration sur votre salon de l’emploi : un appel modèle en direct, et le coût affiché.',
      'Une intervention courte sur le métier de « passerelle IA » — un poste qui n’existe pas encore dans les organigrammes tunisiens.',
      'Notre logo sur vos supports si vous le souhaitez ; le vôtre n’est pas demandé.',
    ],
    closing:
      "Envoyez-moi le contact du service des partenariats et je vous adresse une convention type d'une page, à corriger comme vous voulez.",
    to: 'ucginfo@universitecentrale.tn',
    subject: 'Zaino AI × Université Centrale — convention de partenariat, sans frais',
  },
  {
    key: 'esb',
    org: 'ESPRIT School of Business',
    greeting: 'Bonjour,',
    accroche:
      "Vos étudiants en management vont piloter des budgets d'IA sans jamais avoir vu une facture de tokens. C'est le trou que Zaino peut combler concrètement, avec des chiffres réels en dinars.",
    programmeAsk:
      "une intervention dans un cours ou un atelier, et un accès gratuit pour un projet étudiant de votre choix.",
    offer: [
      'Un atelier « ce que coûte vraiment l’IA » : un budget de tokens réel, dépensé en direct devant la classe, avec la facture en dinars.',
      'Des clés API pour le projet retenu, quota couvert par nous.',
      'Un jeu de données d’usage anonymisé pour un cas d’étude (volumes, coûts, effets de bord).',
      'Une intervention en français ou en anglais, une heure, sur place ou à distance.',
    ],
    closing:
      "Dites-moi le créneau qui vous arrange dans le semestre et je m'adapte au format de votre cours.",
    to: 'contact.esb@esprit.tn',
    subject: 'Zaino AI × ESB — atelier « ce que coûte vraiment l’IA »',
  },

  // ── Tunisie : institution et écosystème ────────────────────────────
  {
    key: 'ccitf',
    org: 'CCITF',
    greeting: 'Bonjour,',
    accroche:
      "La CCITF est la passerelle d'affaires entre la Tunisie et la France, et vos adhérents sont exactement les PME qui cherchent à réduire une facture d'IA libellée en euros. Zaino leur propose la même chose en dinars, avec une facture locale.",
    programmeAsk:
      "une place sur un événement de votre réseau, ou une présentation à vos adhérents startups ; l'adhésion startup à 350 DT est aussi une option que j'envisage.",
    offer: [
      'Une présentation de trente minutes à vos adhérents : une passerelle IA, facturée en dinars, hébergée en Tunisie.',
      'Des accès gratuits pour dix startups de votre réseau, trois mois, quota couvert par nous.',
      'Un article court en français pour votre newsletter, sur le coût réel d’un appel modèle comparé à un revendeur européen.',
      'Notre retour d’expérience de création en Tunisie, si cela sert votre mission d’accompagnement.',
    ],
    closing:
      "Dites-moi à quel événement cela pourrait s'articuler, ou à qui je dois m'adresser pour l'adhésion startup.",
    to: 'contact@ccitf.org',
    subject: 'Zaino AI × CCITF — accès IA pour vos startups adhérentes',
  },
  {
    key: 'tds',
    org: 'Tunisia Digital Summit',
    greeting: 'Bonjour,',
    accroche:
      "Le TDS réunit chaque année les DSI et les décideurs qui achètent de l'IA en Tunisie, et vous avez été le premier à ouvrir la Startup World Cup au pays. Zaino est exactement le genre de brique d'infrastructure que votre programme Startup met en avant — sauf qu'elle est déjà en production.",
    programmeAsk:
      "une place de partenaire ou d'exposant sur l'édition 2027 (12–13 mai, Radisson Blu), au tarif startup.",
    offer: [
      'Une démonstration en direct sur le stand : une clé, un appel, le coût affiché en dinars.',
      'Une table ronde ou un talk sur la souveraineté de l’IA vue depuis une PME tunisienne.',
      'Des accès gratuits pour les startups sélectionnées à votre Startup World Cup régionale.',
      'Notre logo sur vos supports ; nous ne demandons rien en retour sur les vôtres.',
    ],
    closing:
      "Envoyez-moi le dossier partenaire 2027 et le tarif startup, et je vous réponds dans la semaine.",
    to: 'contact@tpm.tn',
    subject: 'Zaino AI × TDS 2027 — partenaire startup, 12–13 mai',
  },
  {
    key: 'smartcapital',
    org: 'Smart Capital',
    greeting: 'Bonjour,',
    accroche:
      "Vous pilotez le Startup Act et le programme AIR², dont j'ai vu la fenêtre de candidature du 1er au 22 décembre. Zaino est une passerelle LLM en production, facturée en dinars, et je veux que le dossier soit carré plutôt que pressé.",
    programmeAsk:
      "deux choses : la marche à suivre exacte pour le pré-label, et si le programme AIR² accepte une candidature d'une société en cours de création.",
    offer: [
      'Un échange de quinze minutes pour cadrer mon dossier avant le dépôt, plutôt qu’un dossier refusé pour une pièce manquante.',
      'Des accès IA gratuits pour les porteurs de projet que vous accompagnez, si cela sert vos cohortes.',
      'Un retour écrit sur le parcours de labellisation, du point de vue d’un fondateur, que vous pourrez utiliser ou ignorer.',
    ],
    closing:
      "Si vous préférez que je passe par le portail sans vous solliciter, dites-le simplement et je le ferai — mais un pré-label refusé pour une formalité coûte six mois.",
    to: 'hello@startup.gov.tn',
    subject: 'Zaino AI — question sur le pré-label et le programme AIR²',
  },
  {
    key: 'apii',
    org: 'APII',
    greeting: 'Bonjour,',
    accroche:
      "Vos zones industrielles et vos programmes d'appui aux PME touchent des entreprises qui veulent de l'IA mais n'ont ni carte en devises ni budget en euros. Zaino répond à ça depuis la Tunisie, en dinars.",
    programmeAsk:
      "un contact au sein du service qui accompagne les startups innovantes, et une place dans une de vos actions de sensibilisation.",
    offer: [
      'Une intervention sur l’IA pratique pour les PME industrielles : ce qu’elle coûte, ce qu’elle remplace, ce qu’elle ne fait pas.',
      'Des accès gratuits pour les entreprises de vos pépinières, quota couvert par nous.',
      'Un document d’une page en français et en arabe, diffusable à vos adhérents.',
    ],
    closing:
      "Indiquez-moi la bonne personne et je lui écris directement, sans vous faire relayer.",
    to: 'apii@apii.tn',
    subject: 'Zaino AI × APII — IA en dinars pour les PME de vos zones',
  },

  // ── Tunisie : entreprises et grands groupes ────────────────────────
  {
    key: 'vermeg',
    org: 'Vermeg',
    greeting: 'Bonjour,',
    accroche:
      "Vermeg vend des logiciels financiers à des banques qui, de plus en plus, demandent où tournent les modèles et à qui elles paient quoi. Une passerelle facturée en dinars, hébergée chez un partenaire tunisien, est une réponse directe à cette question — et non un argument de vente théorique.",
    programmeAsk:
      "un échange avec votre équipe partenariats ou innovation, et une place dans votre programme d'innovation si vous en avez un.",
    offer: [
      'Une démonstration technique à votre équipe : les trois formats (OpenAI, Anthropic, Responses), les embeddings et le rerank auto-hébergés.',
      'Un pilote gratuit, trois mois, sur un cas d’usage que vous choisissez.',
      'Une intégration documentée : nous écrivons la page d’intégration avec votre équipe, pas l’inverse.',
      'Notre retour sur ce qui casse quand on passe d’une clé étrangère à une clé locale.',
    ],
    closing:
      "Si le sujet appartient à quelqu'un d'autre chez vous, transférez-moi ce mail — je lui écrirai avec le même niveau de détail.",
    to: 'communication@vermeg.com',
    subject: 'Zaino AI × Vermeg — IA souveraine pour vos clients bancaires',
  },
  {
    key: 'honoris',
    org: 'Honoris United Universities',
    greeting: 'Bonjour,',
    accroche:
      "Honoris regroupe des institutions dans dix pays africains, dont ESPRIT, l'Université Centrale et l'ESB en Tunisie. Une convention unique avec le groupe donnerait à vos étudiants un accès IA dans plusieurs pays à la fois — c'est plus utile qu'une école à la fois.",
    programmeAsk:
      "une convention groupe, ou une mise en relation avec la personne qui gère les partenariats académiques pour la Tunisie.",
    offer: [
      'Des clés API gratuites pour les étudiants en informatique de vos institutions tunisiennes, quota couvert par nous.',
      'Une intervention sur la souveraineté de l’IA, du point de vue d’un fondateur africain — dans le format de votre choix.',
      'Des données d’usage anonymisées pour vos rapports d’accréditation.',
      'Le même dispositif déployable dans vos autres pays, si le test tunisien convainc.',
    ],
    closing:
      "Je peux commencer par une seule institution d'ici la fin du semestre, puis étendre — dites-moi par laquelle vous préférez commencer.",
    to: 'contact@honoris.net',
    subject: 'Zaino AI × Honoris — accès IA pour vos étudiants en Tunisie',
  },
  {
    key: 'wevioo',
    org: 'Wevioo',
    greeting: 'Bonjour,',
    accroche:
      "Wevioo livre des projets numériques à des entreprises et des administrations tunisiennes, et l'IA entre désormais dans ces cahiers des charges. Une brique locale, compatible OpenAI, évite à vos équipes de réécrire une intégration à chaque appel d'offres.",
    programmeAsk:
      "un échange technique avec votre équipe avant-vente, et une place dans votre programme partenaires s'il existe.",
    offer: [
      'Un accès de test à l’API avec des quotas larges, sans engagement et sans frais.',
      'Un document d’intégration d’une page, en français, pour vos réponses aux appels d’offres.',
      'Un support technique direct, par email, pendant la durée du pilote.',
      'Une démonstration de compatibilité : le même code OpenAI, changé d’une seule ligne de base URL.',
    ],
    closing:
      "Dites-moi qui je dois solliciter et je lui adresse l'accès de test, sans passer par un processus commercial.",
    to: 'contact@wevioo.com',
    subject: 'Zaino AI × Wevioo — une brique IA locale pour vos projets',
  },

  // ── Europe : institutions de financement ───────────────────────────
  {
    key: 'proparco',
    org: 'Proparco',
    greeting: 'Bonjour,',
    accroche:
      "Proparco finance des entreprises qui construisent des infrastructures en Afrique, et l'IA en est une désormais. Zaino est une passerelle LLM facturée en dinars, hébergée chez des partenaires tunisiens — une brique d'infrastructure numérique, pas une application.",
    programmeAsk:
      "une mise en relation avec le programme ou l'équipe qui accompagne les startups africaines en amorçage, plutôt qu'un guichet de financement direct.",
    offer: [
      'Un dossier de deux pages : produit, marché, coût d’infrastructure, ce qui manque.',
      'Un accès de test complet pour votre équipe, sans frais.',
      'Notre retour d’expérience sur les obstacles réels d’une startup tunisienne pré-revenu — utile à vos analyses de portefeuille.',
    ],
    closing:
      "Si ce n'est pas votre guichet, indiquez-moi lequel et je m'adresse au bon endroit sans vous faire relayer.",
    to: 'proparco@proparco.fr',
    subject: 'Zaino AI — infrastructure IA en Tunisie, demande d’orientation',
  },
  {
    key: 'eu-delegation',
    org: 'Délégation de l’Union européenne en Tunisie',
    greeting: 'Bonjour,',
    accroche:
      "L'UE finance depuis des années l'écosystème d'innovation tunisien, notamment via Innov'i – EU4Innovation, qui s'est achevé. Zaino en est un résultat direct : une passerelle IA en production, en dinars, construite par un fondateur tunisien sans capital étranger.",
    programmeAsk:
      "l'orientation vers les instruments qui ont pris le relais d'Innov'i, et les appels à projets ouverts aux startups tunisiennes numériques.",
    offer: [
      'Un résumé de deux pages sur ce qui a été construit et ce qui a été payé par qui.',
      'Un accès de test complet pour votre équipe, sans frais.',
      'Une disponibilité pour un entretien, en français ou en anglais, si un cas d’usage vous intéresse.',
    ],
    closing:
      "Un simple renvoi vers la bonne page ou la bonne personne suffit ; je ne demande pas de financement à ce stade.",
    to: 'Delegation-Tunisia@eeas.europa.eu',
    subject: 'Zaino AI — startup tunisienne, orientation vers vos instruments',
  },
  {
    key: 'giz',
    org: 'GIZ Tunisie',
    greeting: 'Bonjour,',
    accroche:
      "La GIZ soutient les PME et startups tunisiennes depuis des années, souvent en cofinançant des hubs comme The Dot. Zaino est une brique d'infrastructure qui rend ces programmes moins chers : une équipe accélérée n'a plus à payer ses tokens en devises.",
    programmeAsk:
      "un contact au sein du programme d'appui à l'entrepreneuriat, et une place dans une de vos cohortes ou actions de formation.",
    offer: [
      'Des accès gratuits pour les startups de vos cohortes, quota couvert par nous.',
      'Une session de formation d’une heure sur le coût réel d’un appel modèle.',
      'Un retour écrit sur l’usage effectif, pour vos rapports de projet.',
    ],
    closing:
      "Indiquez-moi la personne en charge du portefeuille entrepreneuriat et je lui écris directement.",
    to: 'giz-tunesien@giz.de',
    subject: 'Zaino AI × GIZ Tunisie — accès IA pour vos cohortes',
  },
];

const TEMPLATE = join(process.cwd(), 'lib/email/templates/sponsor-programme.html');

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderSponsorHtml(t: Target): string {
  const rows = t.offer
    .map(
      (s, i) =>
        `<tr><td valign="top" style="padding:0 0 8px 0;width:18px;color:#4922e5;font-weight:700;font-family:Arial,sans-serif;">${i + 1}</td>` +
        `<td class="dm-body-text" style="padding:0 0 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#52525b;">${esc(s)}</td></tr>`,
    )
    .join('');
  const out = readFileSync(TEMPLATE, 'utf8')
    .replace(/\{\{GREETING\}\}/g, esc(t.greeting))
    .replace(/\{\{ORG\}\}/g, esc(t.org))
    .replace(/\{\{ACCROCHE\}\}/g, esc(t.accroche))
    .replace(/\{\{PROGRAMME_ASK\}\}/g, esc(t.programmeAsk))
    .replace(/\{\{OFFER_ROWS\}\}/g, rows)
    .replace(/\{\{CLOSING\}\}/g, esc(t.closing));
  const left = out.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`placeholders non résolus (${t.key}): ${[...new Set(left)].join(', ')}`);
  return out;
}

export function renderSponsorText(t: Target): string {
  const offers = t.offer.map((s, i) => `${i + 1}. ${s}`).join('\n');
  return (
    `${t.greeting}\n\n` +
    `Je suis Louay Rjili, fondateur de Zaino AI à Tunis. Nous exploitons une passerelle qui vend l'accès aux modèles d'IA facturé en dinars : une seule clé, compatible OpenAI et Anthropic, quatre niveaux de modèles, plus les embeddings et le rerank. Le service tourne en production.\n\n` +
    `${t.accroche}\n\n` +
    `Ce que Zaino propose :\n${offers}\n\n` +
    `Ce que je demande : ${t.programmeAsk}\n\n` +
    `${t.closing}\n\n` +
    `Je préfère être franc sur un point : Zaino n'a pas encore de revenu récurrent. Ce que nous avons, c'est un produit qui fonctionne et une infrastructure qui coûte peu — c'est pour cela que notre contribution peut être en nature plutôt qu'en dinars.\n\n` +
    `Bien à vous,\nLouay Rjili\nFondateur, Zaino AI\nteam@zaino-ai.com · https://zaino-ai.com\n`
  );
}
