/**
 * French changelog — the same 18 entries as `entries.ts`, same order, same
 * versions and dates. Kept as a parallel array so `changelogFor(locale)`
 * returns either and the page renders one list.
 */
import type { ChangelogEntry } from './entries';

export const CHANGELOG_FR: ChangelogEntry[] = [
  {
    version: 'v1.16.0',
    date: '31 déc. 2026',
    title: 'Nouveaux modèles en ligne — Sonnet 5.5, Opus 5.6, GPT 6.3 Astra et Fable 5.2',
    description:
      'Les quatre alias Zaino tournent désormais sur de nouveaux moteurs : Fast sur Sonnet 5.5, Smart sur Opus 5.6, Frontier sur GPT 6.3 Astra et Fable sur Fable 5.2. Mêmes noms, mêmes prix, mêmes clés — seuls les moteurs en dessous ont changé.',
    details: [
      {
        heading: 'Fast tourne sur Sonnet 5.5',
        body: 'Fast est désormais propulsé par Sonnet 5.5, le plus léger des quatre moteurs. Il reste le niveau à fort volume pour les brouillons, la classification et les traitements en masse, au même prix de 1,00 $ / 5,00 $ par Mtok. Demandez-le avec "model": "fast".',
      },
      {
        heading: 'Smart tourne sur Opus 5.6',
        body: 'Smart est désormais propulsé par Opus 5.6, le niveau de codage quotidien pour les agents, l’appel d’outils et les bots de support. Les prix sont inchangés à 3,00 $ / 15,00 $ par Mtok. Demandez-le avec "model": "smart".',
      },
      {
        heading: 'Frontier tourne sur GPT 6.3 Astra',
        body: 'Frontier est désormais propulsé par GPT 6.3 Astra, le niveau de raisonnement le plus profond pour les charges de travail longues et les tâches difficiles. Les prix sont inchangés à 15,00 $ / 75,00 $ par Mtok. Demandez-le avec "model": "frontier".',
      },
      {
        heading: 'Fable tourne sur Fable 5.2',
        body: 'Fable est désormais propulsé par Fable 5.2, le niveau d’agents à long horizon pour Max et Enterprise. Les prix sont inchangés à 15,00 $ / 75,00 $ par Mtok. Demandez-le avec "model": "fable".',
      },
      {
        heading: 'Rien d’autre n’a changé',
        body: 'Les alias, les prix, les clés et la fenêtre de contexte de 256 000 tokens sont exactement les mêmes. La passerelle parle désormais directement à un nouvel upstream, et les quatre formats de fil — Anthropic Messages, OpenAI Chat Completions, OpenAI Responses et Gemini — fonctionnent sur chaque niveau.',
      },
    ],
  },
  {
    version: 'v1.15.0',
    date: '27 déc. 2026',
    title: 'Anglais et français partout, et une page pour l’application de bureau',
    description:
      'Le sélecteur de langue couvre désormais toutes les pages du portail, pas seulement la connexion et les paramètres. Il y a aussi une page pour l’application de bureau, et les factures apparaissent dès l’activation d’un forfait.',
    details: [
      {
        heading: 'Anglais et français, partout',
        body: 'Le chat, le tableau de bord, la console d’administration, les tarifs, les modèles, la documentation, le téléchargement, la CLI, la FAQ, le contact, l’état du service, les pages légales, la connexion, l’inscription, l’approbation d’appareil et les pages d’erreur changent tous de langue. Plus rien n’est réservé à l’anglais.',
      },
      {
        heading: 'Une page pour l’application de bureau',
        body: 'agent.zaino-ai.com a désormais /desktop et /desktop/download : une commande Docker lance l’application sur macOS, Windows ou Linux, sans installateur. Elle s’ouvre dans votre navigateur et utilise la clé API que vous avez déjà.',
      },
      {
        heading: 'Les factures apparaissent dès l’activation',
        body: 'La page Facturation actualise sa liste de factures dès que vous appliquez un code d’activation, au lieu d’afficher l’ancienne liste jusqu’à votre prochain rechargement. Un client de retour conserve aussi les reçus d’un compte qu’il a supprimé.',
      },
      {
        heading: 'La limite gratuite, telle qu’annoncée',
        body: 'Relancer une réponse compte désormais comme un de vos 30 messages gratuits par jour, et un compte gratuit ne peut plus générer de clé API depuis une connexion par téléphone. La limite affichée est la limite que vous obtenez.',
      },
      {
        heading: 'Revenir après avoir supprimé votre compte',
        body: 'Se reconnecter crée une nouvelle organisation au lieu d’atterrir sur des pages mortes. Un compte suspendu ne peut plus se supprimer pour lever la suspension, et un code d’essai ne peut plus être réutilisé en supprimant le compte et en revenant.',
      },
      {
        heading: 'Les téléversements fonctionnent sur tous les domaines',
        body: 'Les mêmes limites de téléversement s’appliquent désormais sur cli.zaino-ai.com et agent.zaino-ai.com que sur le site principal, donc une grande pièce jointe se comporte de la même façon quel que soit le domaine utilisé.',
      },
    ],
  },
  {
    version: 'v1.14.0',
    date: '24 déc. 2026',
    title: 'Un seul forfait gratuit, sans date de fin',
    description:
      'L’essai de 3 jours a disparu. Chaque compte sans forfait payant est sur le forfait gratuit : 30 messages de chat par jour, aussi longtemps que vous voulez.',
    details: [
      {
        heading: 'Ce que comprend le forfait gratuit',
        body: 'Fast et Smart dans le chat web, 30 messages par jour, réinitialisés à minuit, heure de Tunis. Le compteur bouge dès que vous envoyez. Les clés API viennent avec un forfait payant.',
      },
      {
        heading: 'Un tableau de bord gratuit plus simple',
        body: 'Les comptes gratuits voient leurs messages du jour, la facturation et les paramètres. Les clés API, la consommation et la documentation API s’ouvrent avec un forfait payant.',
      },
    ],
  },
  {
    version: 'v1.13.0',
    date: '24 déc. 2026',
    title: 'Des limites plus claires, des réponses plus rapides et un tableau de bord plus propre',
    description:
      'Le chat et le tableau de bord affichent désormais l’enveloppe qui s’applique à votre forfait. Les réponses commencent à affluer plus tôt, et les pages connectées ont une mise en page plus simple.',
    details: [
      {
        heading: 'Vos limites, par forfait',
        body: 'Le forfait gratuit affiche les messages de chat restants aujourd’hui. Un essai affiche ses 50 prompts, partagés entre le chat et l’API, et les messages de chat y sont désormais décomptés. Les forfaits payants affichent un chat illimité et les prompts API restants ce mois-ci.',
      },
      {
        heading: 'Moins d’attente',
        body: 'Les réponses arrivent dès le premier mot. Quand une requête bloque, la passerelle lance une autre tentative au lieu de vous laisser attendre une erreur.',
      },
      {
        heading: 'Tableau de bord et paramètres repensés',
        body: 'Vue d’ensemble, consommation, facturation, clés et paramètres utilisent une seule mise en page aux espacements réguliers, et chaque chiffre n’apparaît qu’une fois. Ils tiennent aussi mieux sur un écran de téléphone.',
      },
      {
        heading: 'À propos, mentions légales et newsletter',
        body: 'Nouvelles pages À propos et Mentions légales, et le formulaire de newsletter dans le pied de page fonctionne désormais.',
      },
      {
        heading: 'Extension VS Code 1.0.2',
        body: 'Une nouvelle version est sur la page de téléchargement. Elle conserve ses données dans ~/.zaino.',
      },
    ],
  },
  {
    version: 'v1.12.0',
    date: '23 déc. 2026',
    title: 'Corrections du chat : pièces jointes, relance et mobile',
    description:
      'Les fichiers que vous joignez atteignent désormais le modèle, une réponse échouée peut être relancée en un clic, et le chat fonctionne mieux sur téléphone.',
    details: [
      {
        heading: 'Des pièces jointes qui arrivent',
        body: 'Les fichiers jusqu’à 20 Mo sont acceptés, les grandes photos sont redimensionnées avant l’envoi et vous pouvez prévisualiser une image avant de l’envoyer. Un fichier qui échoue dit maintenant pourquoi et bloque l’envoi jusqu’à ce que vous le retiriez.',
      },
      {
        heading: 'Relancer et modifier',
        body: 'Une réponse échouée dispose d’un bouton Relancer qui repose la même question. Le curseur ne saute plus quand vous modifiez le milieu d’un message.',
      },
      {
        heading: 'Tous les types de sortie',
        body: 'Les pages générées et les réponses longues s’affichent correctement au lieu de montrer du balisage brut ou d’être tronquées.',
      },
      {
        heading: 'Mobile et barre latérale',
        body: 'Le chat et le tableau de bord s’adaptent aux écrans étroits, et la barre latérale se replie correctement.',
      },
    ],
  },
  {
    version: 'v1.11.0',
    date: '22 déc. 2026',
    title: 'Les forfaits s’activent avec un code, convenu sur WhatsApp',
    description:
      'Le paiement par carte a disparu. Vous convenez du paiement avec nous sur WhatsApp et recevez un code à usage unique qui démarre un mois de Pro ou de Max.',
    details: [
      {
        heading: 'Codes d’activation',
        body: 'Collez le code sur la page Facturation ou Activer un code. Il fonctionne une seule fois et dure un mois à compter du jour où vous l’appliquez. Seul le propriétaire du compte peut l’appliquer, avec un e-mail confirmé.',
      },
      {
        heading: 'Factures par e-mail',
        body: 'Chaque activation donne lieu à une facture numérotée, envoyée en PDF et listée sur la page Facturation.',
      },
      {
        heading: 'Une page Facturation plus simple',
        body: 'Elle affiche votre forfait, son prix, les dates de début et de fin, les jours restants et votre enveloppe mensuelle.',
      },
    ],
  },
  {
    version: 'v1.10.0',
    date: '14 déc. 2026',
    title: 'Une passerelle plus rapide, des comptes mobiles et le français',
    description:
      'La passerelle sous-jacente a été remplacée, les réponses commencent plus tôt, les applications mobiles peuvent accéder à vos conversations, et le parcours de connexion et la navigation principale sont disponibles en français.',
    details: [
      {
        heading: 'Des réponses sans la pause',
        body: 'Le long raisonnement silencieux est désactivé par défaut sur tous les modèles, les réponses reviennent donc directement. Vous pouvez toujours demander plus de réflexion via un réglage d’effort de raisonnement.',
      },
      {
        heading: 'Vos conversations sur mobile',
        body: 'Les clients mobiles utilisant votre clé peuvent accéder aux conversations, projets, mémoires, prompts planifiés et pièces jointes.',
      },
      {
        heading: 'Supprimer votre compte',
        body: 'Une page publique sur /account/delete explique et lance la suppression du compte, et les applications mobiles peuvent supprimer le compte directement.',
      },
      {
        heading: 'Anglais et français',
        body: 'Le sélecteur de langue couvre la connexion, la navigation principale, les cartes de forfait et les paramètres. Une partie du texte des pages reste en anglais uniquement.',
      },
    ],
  },
  {
    version: 'v1.9.0',
    date: '12 déc. 2026',
    title: 'Une API publique, des webhooks et des factures numérotées',
    description:
      'Lisez votre compte depuis votre propre code avec l’API v1, recevez des webhooks signés et téléchargez des factures numérotées.',
    details: [
      {
        heading: 'API v1 et webhooks',
        body: 'Consultez vos modèles et votre consommation par programme, et recevez des appels webhook signés concernant votre compte.',
      },
      {
        heading: 'Des factures vérifiables',
        body: 'Les factures sont numérotées, portent un QR code signé et indiquent la période mensuelle qu’elles couvrent.',
      },
    ],
  },
  {
    version: 'v1.8.0',
    date: '11 déc. 2026',
    title: 'Un forfait gratuit, un chat illimité sur les forfaits payants, des prompts qui mesurent l’API',
    description:
      'Chaque compte peut désormais discuter gratuitement — 30 messages par jour, sans carte, sur les modèles Fast et Smart. Les forfaits payants rendent le chat illimité et réservent l’enveloppe mensuelle de prompts à l’API uniquement, de sorte que dépenser vos prompts dans Claude Code ne vous empêche plus de discuter, et discuter toute la journée ne consomme plus votre enveloppe API.',
    details: [
      {
        heading: 'Le forfait gratuit',
        body: 'Un nouveau compte, ou un compte dont le forfait a pris fin, peut parler à Fast et Smart gratuitement — 30 messages par jour, réinitialisés à minuit, heure de Tunis. Le forfait gratuit n’a pas de clés API ; une carte les débloque. Annuler un forfait payant vous fait désormais basculer sur le forfait gratuit au lieu de vous bloquer, une carte expirée ne coupe donc plus le chat.',
      },
      {
        heading: 'Chat illimité sur Pro, Max et Enterprise',
        body: 'Sur un forfait payant, le nombre de messages de chat n’est plus décompté. Le chat ne se met jamais en pause parce que vous avez dépensé vos prompts API, et l’enveloppe API ne diminue jamais parce que vous avez eu une longue conversation. Le pied du chat affiche désormais ce qu’il reste des prompts API — clairement étiquetés API — au lieu d’un chiffre unique qui arrêtait le chat.',
      },
      {
        heading: 'Les prompts mesurent l’API, un message chacun',
        body: 'L’enveloppe mensuelle sur Pro (500) et Max (1 000) compte les prompts que vous envoyez avec une clé API — depuis Claude Code, VS Code ou les SDK. Un message à l’API est un prompt ; les appels d’outils, les nouvelles tentatives et les conversations rejouées ne s’additionnent pas. Quand le mois est épuisé, l’API se met en pause jusqu’au renouvellement, et le chat continue de fonctionner.',
      },
      {
        heading: 'Le forfait gratuit est sur la page Tarifs, annoncé d’emblée',
        body: 'Une carte Gratuit et une colonne de comparaison se trouvent au-dessus des trois forfaits payants, et la FAQ répond directement aux deux questions que cela soulève : ce que comprend le forfait gratuit, et ce que signifie « chat illimité » à côté d’une enveloppe fixe de prompts. L’essai est inchangé — trois jours, 50 prompts, sans carte.',
      },
    ],
  },
  {
    version: 'v1.7.0',
    date: '10 déc. 2026',
    title: 'Un nouveau site marketing — méga-menu, assistant intégré, nouveaux tarifs',
    description:
      'Le site public a été reconstruit autour de la question avec laquelle un visiteur arrive réellement. L’en-tête ouvre désormais un menu complet au lieu de cacher onze pages dans le pied de page, et un assistant flottant répond aux questions sur les forfaits, les modèles et les tarifs sans quitter la page. La page Tarifs commence par le prix au lieu d’un paragraphe.',
    details: [
      {
        heading: 'Un en-tête qui montre tout le produit',
        body: 'Trois menus groupés — Produit, Ressources et Entreprise — ouvrent un panneau pleine largeur sous la barre, chacun avec une phrase indiquant ce qu’est cette section à côté des liens qu’il contient. Tarifs, Modèles, Bac à sable, Documentation, Connecter, la CLI et l’extension, Nouveautés, Contact, État du service et FAQ y figurent désormais. Chaque lien est vérifié contre l’arborescence des pages en CI, une entrée de menu ne peut donc pas pointer vers une page inexistante.',
      },
      {
        heading: 'L’assistant Zaino, sur chaque page marketing',
        body: 'Une petite mascotte se tient dans le coin de la brochure et répond aux questions sur les forfaits, l’enveloppe de prompts, les modèles et comment démarrer. Elle s’appuie sur le catalogue publié — elle ne peut pas citer un prix que la page Tarifs ne contient pas — et reste strictement dans le périmètre de Zaino. Quand une question nécessite une personne, elle vous transmet à l’équipe sur WhatsApp. Elle n’apparaît que sur le site public, jamais dans l’application ni au paiement.',
      },
      {
        heading: 'Des tarifs qui se lisent comme une facture',
        body: 'Le prix est désormais dans le premier écran : Pro, Max et Enterprise forment une seule rangée discrète au-dessus de la ligne de flottaison, chaque chiffre étant dérivé du même catalogue que les cartes ci-dessous. Chaque section partage une même largeur de contenu, les cartes de forfait se détachent de la page au lieu d’être dessinées en contours, et le paragraphe qui était imprimé deux fois sur un même écran a disparu.',
      },
      {
        heading: 'Les étiquettes de niveau nomment les forfaits que nous vendons réellement',
        body: 'Les cartes de modèles sur /models étiquetaient les niveaux avec l’échelle à cinq forfaits retirée en novembre — « Solo · Starter », « Pro · Team · Business » — et les pastilles étaient tronquées à quatre de front. Elles lisent désormais l’échelle à trois forfaits en vigueur : Pro, Max et Enterprise sur contrat.',
      },
    ],
  },
  {
    version: 'v1.6.0',
    date: '9 déc. 2026',
    title: 'Trois forfaits tarifés en prompts, et un paiement par carte uniquement',
    description:
      'L’échelle compte désormais trois forfaits — Pro à 40 DT pour 500 prompts, Max à 70 DT pour 1 000, et Enterprise sur contrat — et un prompt est un message que vous envoyez, quoi qu’il fasse en dessous. Le paiement prend une carte et émet la clé en moins d’une minute ; un virement se convient sur WhatsApp. Chaque abonnement existant a été maintenu aux conditions qu’il avait achetées.',
    details: [
      {
        heading: 'Un message, un prompt',
        body: 'Un appel d’outil, une requête réessayée et une conversation rejouée ne coûtent rien de plus, le nombre sur la carte de forfait est donc le nombre de messages que vous pouvez réellement envoyer. Les jetons sont toujours mesurés et affichés sur le tableau de bord — vous voyez ce que coûte le mois — mais ils ne bloquent jamais un modèle. Seule l’inférence réussie compte ; une requête échouée ne dépense jamais de prompt.',
      },
      {
        heading: 'Pro et Max diffèrent par une seule chose : Fable',
        body: 'Pro atteint Fast, Smart et Frontier sur 500 prompts et cinq clés. Max ajoute Fable — le niveau d’agent à long horizon — sur 1 000 prompts et dix clés. Aucun n’est une variante bridée et aucun n’a une fenêtre de contexte réduite : chaque modèle qu’un forfait débloque est servi à pleine capacité.',
      },
      {
        heading: 'Carte au paiement, virement sur WhatsApp',
        body: 'Payez par carte et votre clé est émise automatiquement. Si une carte fonctionnant à l’étranger n’est pas une option, écrivez-nous et nous prendrons un virement à la place. Dans les deux cas, le forfait change dès qu’il est approuvé, sans engagement ni prélèvement surprise en cours de mois.',
      },
    ],
  },
  {
    version: 'v1.5.0',
    date: '10 déc. 2026',
    title: 'Un chat qui montre son travail — recherche, raisonnement et notes',
    description:
      'La surface de chat a reçu une barre de conversations reconstruite, une recherche web en direct qui indique ce qu’elle a réellement lu, un raisonnement repliable et un moyen de noter une réponse. En dessous, l’indicateur de réflexion ne ressemble plus à une barre de progression bloquée.',
    details: [
      {
        heading: 'Une recherche qui dit ce qu’elle a trouvé',
        body: 'Activer la recherche renvoie les pages que le modèle a réellement consultées, pas un nombre fixe. La recherche approfondie lit les pages plutôt que leurs résumés, et les deux réglages sont par conversation. Les sources sont listées au-dessus de la réponse, numérotées, et survivent à un rechargement.',
      },
      {
        heading: 'Un raisonnement que vous pouvez ouvrir, des notes que vous pouvez laisser',
        body: 'Un modèle qui délibère affiche désormais sa réflexion dans un panneau qui s’ouvre pendant qu’il travaille et se replie quand la réponse commence — jamais mélangé à la réponse. Toute réponse terminée peut être notée d’un pouce en l’air ou en bas ; le même pouce efface la note, et une remarque facultative d’une ligne sur un pouce en bas est le signal le plus précieux.',
      },
      {
        heading: 'Une barre conçue pour un long historique',
        body: 'La barre latérale est désormais un vrai repère de navigation : la conversation ouverte est annoncée à un lecteur d’écran, les groupes se replient, les conversations sont regroupées par jour, et chaque ligne garde son menu accessible au clavier et au toucher. Les projets se placent au-dessus des conversations qu’ils regroupent.',
      },
      {
        heading: 'Un indicateur de réflexion qui donne l’impression de travailler',
        body: 'Les deux barres factices sous « Réflexion » animaient un reflet qui, au mauvais moment, ressemblait à une barre de progression figée à 60 %. Elles forment désormais un lavis uniforme qui pulse doucement, et en mouvement réduit elles restent immobiles — pas de bande mobile, pas de tache sombre coincée d’un côté.',
      },
    ],
  },
  {
    version: 'v1.4.0',
    date: '7 déc. 2026',
    title: 'La CLI Zaino et l’extension VS Code',
    description:
      'Installez Zaino dans le terminal et l’éditeur. La CLI parle le même modèle à clé unique que l’API, et l’extension amène les alias dans VS Code pour changer de niveau sans quitter un fichier.',
    details: [
      {
        heading: 'Une clé, toutes les surfaces',
        body: 'La CLI et l’extension s’authentifient avec la même clé API que vous générez dans le tableau de bord et dépensent la même enveloppe de prompts. Il n’y a rien de plus à souscrire et aucun second compteur à rapprocher.',
      },
      {
        heading: 'Installer en une ligne',
        body: 'Les installateurs et l’extension sont listés sur la page de téléchargement, mis en miroir sur notre propre serveur pour qu’ils restent joignables même quand un registre tiers est lent.',
      },
    ],
  },
  {
    version: 'v1.3.0',
    date: '26 oct. 2026',
    title: 'Édition Halloween — 30 % de réduction sur tous les forfaits jusqu’au 1er novembre',
    description:
      'Tout le produit porte un costume pour la semaine d’Halloween. La page d’accueil, la navigation, les tarifs, la documentation, la connexion, le tableau de bord et le paiement partagent désormais un même look effrayant — et tous les forfaits sont à −30 % jusqu’au 1er novembre 2026 à 00:00, heure de Tunisie. Starter est à 35 DT au lieu de 50 DT ; Pro est à 63 DT au lieu de 90 DT, appliqué automatiquement au paiement.',
    details: [
      {
        heading: 'Une seule réduction, appliquée partout',
        body: 'La promotion Halloween est un seul module de code, pas une réécriture du catalogue : −30 % sur le prix catalogue tant que la fenêtre est ouverte. Les tarifs de la page d’accueil, /pricing, la page Facturation du tableau de bord, les cartes de paywall et le paiement lisent tous le même chiffre réduit, aucune surface ne peut donc annoncer un prix qu’une autre ne facturera pas. La facturation annuelle conserve ses 20 % d’économie habituels en plus.',
      },
      {
        heading: 'Prix de base corrigés à 50 DT et 90 DT',
        body: 'Starter est désormais affiché à 50 DT et Pro à 90 DT — les chiffres que chaque page marketing promettait — au lieu des 59 DT / 307 DT que l’ancien catalogue convertissait. La correction est une migration de base de données à sens unique qui déplace le catalogue lui-même, de sorte que les droits, le dépassement et le reporting gardent leur sens. La vente s’applique ensuite par-dessus : 35 DT et 63 DT jusqu’au 1er novembre.',
      },
      {
        heading: 'Facturé une fois, puis verrouillé',
        body: 'La réduction est appliquée au moment où le paiement est créé, le seul endroit où l’argent circule. Le montant facturé et les cents USD enregistrés comme payés sont tous deux le prix soldé, un changement ultérieur ne re-tarife donc jamais une vente déjà réalisée.',
      },
      {
        heading: 'Des virements en dinars entiers, en trois langues',
        body: 'Les prix sont indiqués en dinars entiers à côté du montant en dollars : 50,000 / 90,000 TND normalement, 35,000 / 63,000 TND pendant la vente. Le récapitulatif de paiement montre l’économie avec l’original barré, et la ligne de promotion est traduite en FR et EN. La fenêtre se ferme automatiquement à 00:00, heure de Tunisie, le 1er novembre ; les prix catalogue et le reste du produit ne sont pas affectés.',
      },
    ],
  },
  {
    version: 'v1.2.0',
    date: '22 oct. 2026',
    title: 'Recentrage de Pro — 1 000 Smart + 500 Frontier',
    description:
      'Pro est désormais le forfait puissance : 1 000 prompts Smart et 500 prompts Frontier par période. Fast reste réservé à Starter, chaque niveau a donc un rôle clair.',
    details: [
      {
        heading: 'Ce qui a changé',
        body: 'Pro passe de {fast, smart, frontier} à {smart, frontier} avec des limites de {smart: 1000, frontier: 500} prompts. Starter reste inchangé à {fast, smart}. Les clés Pro existantes perdent `fast` à la prochaine synchronisation des droits ; tableaux de bord, documentation, tarifs, FAQ et tableau de comparaison des forfaits montrent tous la nouvelle forme.',
      },
      {
        heading: 'Pourquoi',
        body: 'Fast est le niveau Starter à fort volume. L’intégrer à Pro brouillait les niveaux et laissait la dépense de Pro se diluer sur trois modèles. Pro concentre désormais son enveloppe là où cela compte : le travail quotidien équilibré (Smart) et le raisonnement le plus difficile (Frontier).',
      },
    ],
  },
  {
    version: 'v1.1.5',
    date: '22 oct. 2026',
    title: 'Client de bureau — en développement',
    description:
      'Un agent Zaino AI autonome (macOS, Windows et Linux) est en développement, construit depuis son propre dépôt (Louay0007/zaino-desktop). Il n’est pas encore téléchargeable : il n’y a aucun installateur sur ce serveur et aucune version de bureau à récupérer. La CLI et l’extension VS Code sont les clients livrés aujourd’hui.',
    details: [
      {
        heading: 'Pas encore téléchargeable — corrigé',
        body: 'Cette entrée promettait auparavant des artefacts macOS .dmg, Windows .exe et Linux .deb/.rpm/AppImage mis en miroir sous /downloads/v1.1.5, avec des mises à jour automatiques dans l’application. Aucun de ces fichiers n’existe sur le serveur (chaque URL renvoie 404), la promesse est donc retirée jusqu’à leur livraison. La page de téléchargement ne liste que ce qui est réellement servi.',
      },
      {
        heading: 'Quoi utiliser aujourd’hui',
        body: 'La CLI (`npm install -g zaino-ai`, v4.0.1) et l’extension VS Code (zaino-1.0.1.vsix) exécutent le même cœur d’agent contre le même forfait Zaino. Quand la version de bureau sera publiée, cette entrée sera remplacée par la vraie liste d’artefacts et la page de téléchargement mise à jour dans le même commit.',
      },
    ],
  },
  {
    version: 'v1.1.0',
    date: '21 oct. 2026',
    title: 'Nouvelle flotte — Fast, Smart et Frontier',
    description:
      'Zaino est de retour en ligne sur une infrastructure officielle toute neuve. La passerelle sert trois niveaux derrière nos trois alias : Fast, Smart et Frontier — de retour dans le forfait Pro. Le tableau de bord, la documentation et les tarifs reflètent désormais les vrais tarifs.',
    details: [
      {
        heading: 'Fast',
        body: 'Travail à fort volume à 1,00 $ / 5,00 $ par Mtok : brouillons, classification, transformations en masse, chat et copilotes. Disponible sur Starter et Pro. Demandez-le avec "model": "fast".',
      },
      {
        heading: 'Smart',
        body: 'Niveau équilibré du quotidien à 3,00 $ / 15,00 $ par Mtok : agents, appels d’outils, bots de support. Disponible sur Starter et Pro. Demandez-le avec "model": "smart".',
      },
      {
        heading: 'Frontier revient',
        body: 'Raisonnement de classe Mythos à 15,00 $ / 75,00 $ par Mtok pour les charges de travail longues les plus difficiles : raisonnement profond, agents multi-étapes, tâches difficiles. Pro uniquement, avec 250 prompts par période. Demandez-le avec "model": "frontier". Frontier avait été retenu pendant la migration et est désormais entièrement mesuré et facturé.',
      },
      {
        heading: 'Tarification des jetons, corrigée partout',
        body: 'Chaque surface qui affichait encore les anciens noms de modèles ou tarifs a été mise à jour en une passe : la documentation client (/docs models), l’aperçu des tarifs, le tableau de facturation du tableau de bord, les compteurs de prompts, la page de téléchargement, la FAQ et la page d’activation. Aucun nom amont n’atteint jamais la surface client — seulement fast, smart, frontier.',
      },
      {
        heading: 'Ce qui a changé sous le capot',
        body: 'La flotte de passerelles a migré vers l’infrastructure officielle Zaino. La table des prix, le catalogue et le pipeline de facturation ont tous été déplacés vers haiku-5.5 / sonnet-5.5 / opus-5.5 en une seule version, et la liste autorisée du forfait Pro ainsi que les limites de prompts ont été restaurées pour inclure frontier.',
      },
    ],
  },
  {
    version: 'v1.0.1',
    date: '17 oct. 2026',
    title: 'Lancement officiel — intégrations Codex et Claude Code',
    description:
      'Zaino AI v1.0.1 marque notre lancement public officiel. Connectez vos flux de travail de codage IA existants via des intégrations natives avec OpenAI Codex et Anthropic Claude Code.',
    details: [
      {
        heading: 'Intégration Codex',
        body: 'Connectez OpenAI Codex directement à Zaino AI via notre point d’accès API compatible OpenAI. Remplacez votre clé OpenAI par votre clé API Zaino — aucun changement de code requis. Toutes les requêtes Codex passent par l’infrastructure sous licence de Zaino avec suivi automatique des dépenses et facturation par requête.',
      },
      {
        heading: 'Intégration Claude Code',
        body: 'Utilisez Anthropic Claude Code avec Zaino AI via notre API compatible Anthropic. Configurez votre ANTHROPIC_BASE_URL pour pointer vers le point d’accès de Zaino et authentifiez-vous avec votre clé API Zaino. Prise en charge complète de l’utilisation d’outils, de la réflexion étendue et des conversations multi-tours.',
      },
      {
        heading: 'Application de bureau',
        body: 'Une application de bureau multiplateforme (macOS, Windows et Linux) figurait sur la feuille de route du lancement. Elle n’a pas été livrée : il n’y a aucun installateur à télécharger, la CLI et l’extension VS Code sont donc les clients disponibles aujourd’hui. Voir l’entrée v1.1.5 pour l’état actuel.',
      },
      {
        heading: 'Tableau de bord unifié',
        body: 'Surveillez toute l’utilisation de vos outils de codage IA depuis un seul endroit. Suivez les requêtes, les jetons et les coûts sur Codex, Claude Code et tout autre client compatible. Définissez des plafonds de dépense par intégration, consultez les tendances d’utilisation historiques et exportez des rapports de facturation.',
      },
      {
        heading: 'Facturation à la requête',
        body: 'Ne payez que ce que vous utilisez avec une tarification transparente par requête. Définissez des plafonds de dépense stricts qui mettent automatiquement les intégrations en pause lorsqu’ils sont atteints — pas de factures surprises. Visibilité des coûts en temps réel dans le tableau de bord web et l’application de bureau.',
      },
      {
        heading: 'Paiement local, facturation locale',
        body: 'Payez en dinars avec une facture tunisienne, sans avoir besoin d’une carte de crédit internationale. Le produit est depuis passé à un rail carte ; le prix en dinars reste indiqué sur chaque forfait.',
      },
    ],
  },
];
