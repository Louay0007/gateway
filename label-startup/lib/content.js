'use strict';

/**
 * All fifteen slides: visible copy, speaker notes, and which template
 * each one uses.
 *
 * THE 45-WORD RULE. The brief caps visible words at 45 per slide and also
 * prescribes literal copy that runs well past it. Where both hold, the
 * copy here is the prescribed argument cut to the shortest form that keeps
 * every claim. Table cells and column headers are structure, not prose,
 * and are counted separately; `build.js` prints both numbers for every
 * slide so the overage is visible rather than assumed.
 *
 * Every figure below appears in the brief's closed list.
 */

module.exports = [
  // ── 1 ────────────────────────────────────────────────────────────────
  {
    n: 1, template: 'A',
    coverTitle: 'Zaino AI',
    coverSub: "Une plateforme tunisienne d'accès aux modèles d'IA, facturée en dinars",
    coverFoot: 'Pré-label Startup Act — article 4 · Louay Rjili · zaino-ai.com',
    notes:
      "Le produit tourne déjà : ce dossier ne présente pas une idée mais un service en production avec un premier client payant. " +
      "Le comité évalue deux critères, l'innovation et la scalabilité, et la démonstration s'organise autour d'eux. " +
      "Zaino AI est une passerelle d'accès aux modèles les plus performants du marché, dont les modèles Claude, vendue par abonnement et facturée en dinars. " +
      "Le dépôt est fait au titre du Pré-label, article 4, la société n'étant pas encore constituée.",
  },

  // ── 2 ────────────────────────────────────────────────────────────────
  {
    n: 2, template: 'B',
    kicker: 'Le problème',
    title: "Le blocage n'est pas l'accès, c'est le paiement",
    bullets: [
      'Accès technique existant en Tunisie',
      'Compte marchand fermé sans matricule fiscal',
      'Prestataires locaux : société obligatoire',
      'Aucune facture étrangère en dinars',
    ],
    stat: '0',
    statLabel: 'compte marchand accessible sans société',
    notes:
      "La Tunisie figure dans les pays supportés par les fournisseurs d'origine : rien n'empêche techniquement d'utiliser leurs modèles. " +
      "Le blocage est ailleurs, dans la chaîne de paiement, et il est administratif avant d'être financier. " +
      "Un porteur de projet non immatriculé ne peut ouvrir aucun compte marchand, et les prestataires locaux exigent tous une société et un matricule fiscal. " +
      "Aucun fournisseur étranger n'émet de facture en dinars : la dépense existe donc, mais aucune écriture comptable ne peut la recevoir.",
  },

  // ── 3 ────────────────────────────────────────────────────────────────
  {
    n: 3, template: 'B',
    kicker: 'Le contournement',
    title: "Ce que fait un développeur aujourd'hui",
    bullets: [
      "Carte d'un proche adossée à un compte en devises",
      'Accès revendu dans des groupes de messagerie',
      'Identifiant partagé entre collègues',
    ],
    hatchLabel: 'aucune traçabilité',
    notes:
      "Faute de voie officielle, trois contournements se sont installés, et tous coûtent du temps. " +
      "La carte d'un proche adossée à un compte en devises fait porter la dépense sur quelqu'un d'autre, avec un risque de change et un risque relationnel. " +
      "L'accès revendu dans des groupes de messagerie, payé par virement, n'offre ni facture ni recours. " +
      "L'identifiant partagé entre collègues ne dit plus qui consomme quoi, et le jour où l'un d'eux dépasse le plafond, personne ne peut le savoir.",
  },

  // ── 4 ────────────────────────────────────────────────────────────────
  {
    n: 4, template: 'B',
    kicker: 'La solution',
    title: 'Une clé, quatre niveaux, une enveloppe',
    bullets: [
      'Clé unique, compatible OpenAI et Anthropic',
      'Quatre niveaux : fast, smart, frontier, fable',
      'Enveloppe mensuelle partagée entre les modèles',
      'Essai de 3 jours, 1 M de tokens, sans carte',
    ],
    image: 'assets/usage.png',
    imageCaption: 'Tableau de bord d’usage',
    notes:
      "Le client reçoit une clé API unique, compatible à la fois avec OpenAI et Anthropic : les SDK, Claude Code, Cursor et curl fonctionnent sans changement. " +
      "Quatre niveaux, nommés par usage plutôt que par modèle, laissent choisir entre vitesse et capacité selon la tâche. " +
      "L'enveloppe de tokens est mensuelle et partagée entre les modèles du plan, si bien qu'un client bascule d'un niveau à l'autre sans renégocier. " +
      "L'essai dure trois jours et porte sur un million de tokens, sans carte bancaire. " +
      "La capture est le tableau de bord réel, sur un compte de démonstration.",
  },

  // ── 5 ────────────────────────────────────────────────────────────────
  {
    n: 5, template: 'E',
    kicker: 'L’innovation',
    title: 'Nous ne vendons pas un accès brut',
    bullets: [
      'Skills : code, documents, français et arabe',
      'Hooks : filtrer, formater, journaliser, chiffrer',
      'Routage par capacité, garde-fous métier',
      'Affinage progressif sur corpus tunisiens',
    ],
    flow: ['Client', 'Hooks', 'Skills et routage', 'Moteurs'],
    notes:
      "C'est la slide qui décide du vote : le moteur est loué, la couche est construite ici et elle vaut par elle-même. " +
      "Les skills exposés par l'API couvrent le code, l'analyse documentaire et la rédaction en français comme en arabe, sans intégration supplémentaire. " +
      "Les hooks interceptent avant et après l'appel pour filtrer, formater, journaliser et calculer le coût, ce qu'aucun fournisseur d'origine ne propose. " +
      "Le routage par capacité, les garde-fous métier et la mémoire documentaire sont des décisions qui ne se reproduisent pas en changeant de moteur. " +
      "L'affinage progressif sur des corpus tunisiens fait que l'écart avec un accès brut se creuse avec le temps.",
  },

  // ── 6 ────────────────────────────────────────────────────────────────
  {
    n: 6, template: 'B',
    kicker: 'Le compteur',
    title: 'Une passerelle qui compte juste, et s’arrête net',
    leftTitle: 'Le client voit',
    leftBullets: ['Quatre flux, cache compris', 'Enveloppe affichée'],
    rightTitle: 'Le blocage',
    rightBullets: ['Règle évaluée par requête', 'Tous les alias s’arrêtent'],
    braceLabel: 'même fonction',
    callout: "Amont muet : une erreur, jamais un succès.",
    notes:
      "Une passerelle qui compte faux est pire qu'aucune passerelle, parce qu'elle facture au hasard. " +
      "Le grand livre additionne les quatre flux de jetons — entrée, sortie, écriture et lecture de cache — et l'enveloppe consommée s'affiche avec sa date de renouvellement. " +
      "La règle d'autorisation est la même fonction que celle qui produit le compteur, évaluée à chaque requête sans exception. " +
      "À quota atteint, tous les alias du plan s'arrêtent ensemble : un seul qui continuerait de répondre serait un trou dans la facture. " +
      "Si l'amont est injoignable, nous renvoyons une erreur, jamais un succès : l'échec fermé est une promesse commerciale, pas une préférence technique.",
  },

  // ── 7 ────────────────────────────────────────────────────────────────
  {
    n: 7, template: 'C',
    kicker: 'Le produit',
    title: 'Ce qui existe déjà, et se recompte',
    kpis: [
      { value: '58', label: 'migrations à sens unique' },
      { value: '96', label: 'routes API' },
      { value: '50', label: 'pages' },
      { value: '97', label: 'fichiers de tests automatisés' },
      { value: '2', label: 'rails de paiement dont un en construction' },
      { value: '4', label: 'niveaux d’administration' },
    ],
    notes:
      "Ces six chiffres sont mesurables devant le comité et reproductibles sur demande, dans le dépôt, sans accès privilégié. " +
      "Cinquante-huit migrations à sens unique témoignent d'un schéma qui a évolué sans jamais revenir en arrière. " +
      "Quatre-vingt-seize routes API et cinquante pages donnent la surface réelle du produit, pas son plan. " +
      "Quatre-vingt-dix-sept fichiers de tests automatisés expliquent pourquoi deux rails de paiement coexistent sans se contredire. " +
      "Les quatre niveaux d'administration séparent lecture, support, administration et propriété, chacun avec ses pouvoirs.",
  },

  // ── 8 ────────────────────────────────────────────────────────────────
  {
    n: 8, template: 'F',
    kicker: 'Le produit',
    title: 'Le produit en trois écrans',
    shots: [
      { image: 'assets/usage.png', caption: 'Consommation sur la période' },
      { image: 'assets/proof.png', caption: 'Accepté, puis refusé à quota atteint' },
      { image: 'assets/admin.png', caption: 'Console d’administration' },
    ],
    notes:
      "Ces trois captures ont été prises sur la version en production, avec un compte de démonstration et des données réelles. " +
      "Le premier écran montre la consommation sur la période, agrégée depuis le grand livre et non depuis un compteur séparé. " +
      "Le deuxième montre la même conversation avant et après le plafond : la réponse est acceptée, puis la requête suivante est refusée avec un code 403. " +
      "Le troisième montre la console d'administration, où les paiements reçus par pont manuel sont vérifiés un par un. " +
      "Une démonstration live de cinq minutes est possible sur demande, sur un compte neuf.",
  },

  // ── 9 ────────────────────────────────────────────────────────────────
  {
    n: 9, template: 'D',
    kicker: 'Le marché',
    title: 'Le marché, calculé par le bas',
    table: {
      cols: [
        { label: 'Étape', w: 760 },
        { label: 'Base', w: 560 },
        { label: 'Résultat', w: 408, align: 'right' },
      ],
      rows: [
        { cells: ['Emplois TIC en Tunisie', 'FIPA, 2026', '86 000'] },
        { cells: ['Métiers de développement logiciel', 'hypothèse 30 à 45 %', '26 000 à 39 000'], hypo: true },
        { cells: ['Développeurs réellement accessibles', 'hypothèse 10 à 20 %', '3 000 à 6 000'], hypo: true },
        { cells: ['Comptes payants à maturité', 'conversion 15 à 25 %', '600 à 1 000'] },
      ],
    },
    below: 'Plafond à maturité : 475 000 à 792 000 DT par an',
    notes:
      "Le calcul part du bas et assume chaque étape à voix haute, y compris les deux hypothèses. " +
      "La FIPA recense quatre-vingt-six mille emplois dans les technologies de l'information en Tunisie en 2026. " +
      "Les métiers de développement logiciel en représentent entre trente et quarante-cinq pour cent, soit vingt-six à trente-neuf mille personnes. " +
      "Sur ce total, seuls dix à vingt pour cent sont réellement accessibles à un outil payant, ce qui donne trois à six mille développeurs. " +
      "Avec une conversion de quinze à vingt-cinq pour cent, le plafond est de six cents à mille comptes payants, soit quatre cent soixante-quinze mille à sept cent quatre-vingt-douze mille dinars par an : un marché étroit et vrai vaut mieux qu'un marché large et faux.",
  },

  // ── 10 ───────────────────────────────────────────────────────────────
  {
    n: 10, template: 'D',
    kicker: 'La concurrence',
    title: 'Un concurrent sérieux existe, et nous ne le nions pas',
    table: {
      cols: [
        { label: 'Acteur', w: 620 },
        { label: 'Modèle', w: 520 },
        { label: 'Paiement local', w: 328 },
        { label: 'Facture en dinars', w: 260, align: 'right' },
      ],
      rows: [
        { cells: ["Fournisseurs d'origine", 'modèle au token', 'non', 'non'] },
        { cells: ['Agrégateurs internationaux', 'routage en dollars', 'non', 'non'] },
        { cells: ['Promptix', 'crédit prépayé au token', 'oui, via Flouci', 'oui'] },
        { cells: ['Zaino AI', 'abonnement à enveloppe', 'pont D17, puis API agréée BCT', 'oui'], lead: true },
      ],
    },
    below: 'Nous ne prétendons pas occuper seuls ce créneau.',
    notes:
      "Nommer un concurrent est un choix de lucidité : le comité le connaît, et un dossier qui l'omettrait perdrait sa crédibilité en une question. " +
      "Les fournisseurs d'origine vendent au token et n'émettent ni paiement local ni facture en dinars. " +
      "Les agrégateurs internationaux routent en dollars et facturent en devises. " +
      "Promptix propose un crédit prépayé au token, payable via Flouci, et facture en dinars : c'est un concurrent réel sur le paiement. " +
      "La différence se joue sur l'abonnement à enveloppe, l'arabe et les skills, et le pont D17 n'est qu'une étape avant une API agréée par la Banque Centrale.",
  },

  // ── 11 ───────────────────────────────────────────────────────────────
  {
    n: 11, template: 'D',
    kicker: 'Le modèle économique',
    title: 'Cinq formules, un coût fixe connu',
    table: {
      cols: [
        { label: 'Formule', w: 480 },
        { label: 'Prix mensuel', w: 360, align: 'right' },
        { label: 'Enveloppe', w: 508 },
        { label: 'Modèles', w: 380 },
      ],
      rows: [
        { cells: ['Solo', '39 DT', '35 M', 'fast, smart'] },
        { cells: ['Starter', '50 DT', '50 M', 'fast, smart'] },
        { cells: ['Pro', '90 DT', '50 M, 15 clés', 'smart, frontier, fable'], lead: true },
        { cells: ['Team', '250 DT', '150 M, 30 clés', 'smart, frontier, fable'] },
        { cells: ['Business', '500 DT', '400 M, 100 clés', 'smart, frontier, fable'] },
      ],
    },
    below: 'Prépayé par construction · coût fixe voisin de 250 DT par mois',
    notes:
      "Le modèle est prépayé par construction : le client achète une enveloppe, pas un droit d'usage illimité. " +
      "Cinq formules, de trente-neuf à cinq cents dinars par mois, portent des enveloppes de trente-cinq à quatre cents millions de tokens, partagées entre les modèles du plan. " +
      "La ligne Pro est celle que nous poussons : quatre-vingt-dix dinars pour cinquante millions de tokens et l'accès aux trois niveaux supérieurs. " +
      "Le coût fixe d'infrastructure tourne autour de deux cent cinquante dinars par mois, ce qui rend le point mort lisible dès les premiers comptes. " +
      "Je ne donne aucun pourcentage de marge : le prix d'achat amont est encore celui d'un revendeur, et un chiffre de marge serait aujourd'hui inventé.",
  },

  // ── 12 ───────────────────────────────────────────────────────────────
  {
    n: 12, template: 'B',
    kicker: 'Où nous en sommes',
    title: 'Deux jalons franchis, deux nommés',
    milestones: [
      { label: 'Premier client payé sur D17', done: true },
      { label: 'Produit complet en production', done: true },
      { label: 'API de paiement agréée BCT', done: false },
      { label: 'Constitution et Label', done: false },
    ],
    callout: 'D17 est un pont temporaire assumé.',
    notes:
      "Deux jalons sont franchis, deux ne le sont pas, et le dossier les nomme avant que le comité ne les pose comme des objections. " +
      "Le premier client payé sur D17 et le produit complet en production sont derrière nous. " +
      "L'API de paiement d'un établissement agréé par la Banque Centrale dépend de l'obtention du matricule fiscal, donc de la constitution. " +
      "La constitution de la société et le Label sont les deux étapes qui restent, et ce sont celles pour lesquelles nous sollicitons le comité. " +
      "D17 est un pont temporaire assumé : il permet d'encaisser aujourd'hui, il ne prétend pas être un rail marchand.",
  },

  // ── 13 ───────────────────────────────────────────────────────────────
  {
    n: 13, template: 'D',
    kicker: 'La trajectoire',
    title: 'Trois ans d’objectifs, sans historique inventé',
    table: {
      cols: [
        { label: 'Année', w: 400 },
        { label: 'Comptes payants', w: 440, align: 'right' },
        { label: 'Revenu mensuel', w: 444, align: 'right' },
        { label: 'Revenu annuel', w: 444, align: 'right' },
      ],
      rows: [
        { cells: ['Année 1', '100 à 150', '6 600 à 9 900 DT', '79 000 à 119 000 DT'] },
        { cells: ['Année 2', '250 à 350', '16 500 à 23 100 DT', '198 000 à 277 000 DT'] },
        { cells: ['Année 3', '400 à 500', '26 400 à 33 000 DT', '317 000 à 396 000 DT'] },
      ],
    },
    below: 'Objectifs, non projections · aucun historique mesuré',
    notes:
      "Ces lignes sont des objectifs, pas des projections, et l'absence d'historique de conversion mesuré est écrite sur la slide plutôt que passée sous silence. " +
      "Chaque montant se recompose à voix haute : soixante-six dinars par compte, multipliés par le nombre de comptes et par douze. " +
      "Cent à cent cinquante comptes donnent six mille six cents à neuf mille neuf cents dinars par mois. " +
      "Deux cent cinquante à trois cent cinquante comptes montent à seize mille cinq cents à vingt-trois mille cent dinars par mois. " +
      "Quatre cents à cinq cents comptes atteignent vingt-six mille quatre cents à trente-trois mille dinars par mois, tous sous le plafond calculé à la slide neuf.",
  },

  // ── 14 ───────────────────────────────────────────────────────────────
  {
    n: 14, template: 'B',
    kicker: 'L’équipe',
    title: 'Deux personnes, deux périmètres',
    people: [
      {
        initials: 'LR', name: 'Louay Rjili', role: 'Fondateur, ingénieur principal',
        facts: [
          'ISSAT Mateur, Carthage',
          'TypeScript, Node, NestJS, Next.js, Python, Rust',
          'Auteur de la passerelle',
        ],
      },
      {
        initials: 'YC', name: 'Youssef Chaabene', role: 'Co-fondateur, commercial',
        facts: [],
      },
    ],
    foot: 'Dossier Label Startup déposé pour Chabaqa.io, en tant que CTO.',
    notes:
      "L'équipe compte deux personnes et les périmètres ne se recouvrent pas. " +
      "Louay Rjili est fondateur et ingénieur principal, en dernière année de licence à l'ISSAT Mateur, à l'Université de Carthage. " +
      "Il est l'auteur de la passerelle et du tableau de bord, ce qui explique que la dette technique du produit soit assumée par celui qui l'a écrit. " +
      "Youssef Chaabene est co-fondateur, chargé du développement commercial et de la relation client. " +
      "Le fondateur a déjà préparé et déposé un dossier Label Startup pour Chabaqa.io en tant que CTO, jusqu'à son instruction par le comité : le Label n'a pas été obtenu, et le dossier ne le présente pas comme tel.",
  },

  // ── 15 ───────────────────────────────────────────────────────────────
  {
    n: 15, template: 'A',
    kicker: 'Notre demande',
    title: null,
    closingBullets: [
      'Appui à la constitution et au compte marchand',
      'API agréée BCT, dès le matricule fiscal',
      'Exonération d’impôt sur les sociétés',
      'Compte en devises : achats en dollars',
    ],
    closingLine: 'Nous ne demandons pas un rail de contournement. Nous demandons le rail officiel.',
    coverFoot: 'zaino-ai.com · louay.rjilii@gmail.com',
    notes:
      "La demande est en quatre points, et chacun correspond à une étape concrète de la constitution. " +
      "Le premier est un appui administratif : la constitution de la société et l'ouverture du compte marchand. " +
      "Le deuxième est l'accès à l'API de paiement d'un établissement agréé par la Banque Centrale, dès que le matricule fiscal existe. " +
      "Le troisième est l'exonération de l'impôt sur les sociétés, qui compte sur un modèle à marge unitaire faible et volume élevé. " +
      "Le quatrième est le compte en devises, parce que les coûts d'achat sont en dollars et les revenus en dinars, et la phrase de clôture se dit telle quelle.",
  },
];
