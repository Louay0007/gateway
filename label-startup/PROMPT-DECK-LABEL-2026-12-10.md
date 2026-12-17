# Prompt — deck de candidature Startup Act, Zaino AI

Version complétée le 10 décembre 2026. Chaque `[À COMPLÉTER]` du brief d'origine a
été soit rempli par une donnée mesurée, soit supprimé parce qu'il ne correspondait
à rien de réel, soit transformé en `[À TRANCHER]` quand la décision appartient au
fondateur seul. Les corrections de chiffres sont listées en fin de document avec
leur motif.

---

## RÔLE

Tu es directeur artistique et concepteur de pitch decks. Crée un deck de 15 slides
EN FRANÇAIS pour ZAINO AI, une startup tunisienne qui dépose sa candidature au
label STARTUP ACT TUNISIE. Ton sobre, factuel, ambitieux. Public : jury du label
(innovation, potentiel de croissance, équipe, marché). Durée de présentation
visée : 12 minutes.

---

## RÈGLES ABSOLUES

1. N'invente AUCUN chiffre. N'utilise que les données de la section « DONNÉES
   VÉRIFIÉES ». Tout ce qui est marqué `[À TRANCHER : …]` ou `[FACTURE : …]`
   apparaît visiblement dans une zone en pointillés gris, avec le libellé exact,
   pour être remplacé avant envoi. Tu n'as pas le droit d'en ajouter un seul.
2. Ne cite aucune marque d'éditeur de modèles comme partenaire, et n'affiche
   aucun logo tiers. Écris uniquement « compatible avec les formats d'API OpenAI
   et Anthropic » — formats, protocoles, aucun partenariat. Les noms d'outils
   clients (agents de code, éditeurs, SDK) ne sont pas cités nommément : le deck
   parle par catégories (« agents de code en terminal », « éditeurs »,
   « SDK Python et Node », « orchestrateurs »).
3. Typographie française : espace insécable avant `: ; ! ?` et `%` ; guillemets
   « » ; séparateur de milliers = espace (1 000) ; décimale = virgule (0,064) ;
   montants « 40 DT », « 12,80 $ ».
4. Zéro photo de stock, zéro emoji, zéro dégradé coloré, zéro effet 3D, zéro
   ombre portée.
5. **Aucune marge, aucun taux de marge, aucun pourcentage de rentabilité ne doit
   apparaître nulle part.** Le coût d'achat amont n'est pas encore documenté par
   une facture, et deux bases de coût circulent dans les documents internes, à un
   facteur 8 l'une de l'autre. La slide 6 présente le prix, l'unité de facturation
   et la formule de marge ; elle ne la chiffre pas. C'est une exigence, pas une
   préférence.
6. Le deck est daté « décembre 2026 » et ses chiffres de traction sont datés
   « relevés le 10 décembre 2026 ». Toute slide de traction porte cette date.

---

## FORMAT ET DIMENSIONS

- Canvas 16:9, 1920 × 1080 px (équivalent 13,333 × 7,5 po). Export PPTX éditable
  + PDF. Graphiques natifs éditables (pas d'images aplaties).
- Marges de sécurité : 96 px gauche/droite, 72 px haut/bas. Rien d'important hors
  de cette zone.
- Grille 12 colonnes : largeur utile 1 728 px, gouttière 24 px, colonne 122 px.
  Alignements stricts sur cette grille, espacements multiples de 8 px.
- Pied de page sur toutes les slides sauf la 1 : à gauche
  « ZAINO AI · DOSSIER STARTUP ACT · 2026 » ; à droite « 03 / 15 » ; police mono
  18 px, gris #737373, à y = 1008 px.
- Taille minimale de tout texte : 18 px. Maximum 45 mots de corps de texte par
  slide hors graphiques et hors tableaux. Un seul message clé par slide, formulé
  comme une phrase-titre.

---

## DESIGN SYSTEM — NOIR ET BLANC STRICT

Couleurs (seules autorisées) : Noir #000000 · Noir doux #0A0A0A · Gris 900
#171717 · Gris 800 #262626 · Gris 600 #525252 · Gris 500 #737373 · Gris 400
#A3A3A3 · Gris 200 #E5E5E5 · Blanc #FFFFFF.

Rythme : alternance de slides sombres (fond #000, texte #FFF) et claires (fond
#FFF, texte #000), selon la liste plus bas. Sur les slides sombres, l'élément mis
en avant est blanc pur et le reste en gris ; sur les claires, l'élément mis en
avant est noir pur.

Typographies : titres Space Grotesk Bold (repli Inter Bold) ; corps Inter ;
chiffres géants Space Grotesk Bold ; code et étiquettes JetBrains Mono (repli
Consolas).

Échelle typographique (px) : chiffres géants 160–220 · titre de slide 60/66
(max 2 lignes, largeur max 1 400 px) · sous-titre 32/44 · corps 28/40 · légendes
20/28 · étiquettes mono MAJUSCULES 18 avec espacement de lettres 0,12 em.

Éléments graphiques :
- Texture de fond discrète : grille de points 24 px, opacité 6 %.
- Filets fins 1 px (#262626 sur sombre, #000 sur clair) pour structurer ; cartes à
  angles quasi droits (rayon 4 px), bordure 1 px, aucun remplissage coloré.
- Étiquette de section en haut à gauche de chaque slide : mono 18 px, ex.
  « 02 — LE PROBLÈME », précédée d'un petit carré plein 12 × 12 px.
- Icônes : style ligne (type Lucide), trait 2 px, 48 × 48 px, blanches ou noires.
- Logo : wordmark texte « ZAINO » en Space Grotesk Bold avec le Z en évidence, en
  haut à droite à 160 px de large.
- Animations : uniquement fondu + léger glissement vers le haut (300 ms), une
  seule fois ; barres des graphiques qui « poussent » (500 ms). Rien d'autre.

Style des graphiques : à plat, sans 3D, sans dégradé. Étiquettes de données
directement sur les éléments (24 px, gras), pas de légende séparée quand c'est
évitable. Quadrillage 1 px #262626 (sombre) ou #E5E5E5 (clair). Axes 20 px gris.
Les séries se distinguent par la luminosité ET par des hachures diagonales
(accessibilité N&B). Série clé = blanc/noir pur, les autres en nuances de gris.
Chaque graphique a un titre mono en majuscules, une unité, et une ligne de source
en 18 px (ex. « Source : registre interne Zaino, relevé du 10 déc. 2026 »).

---

## DONNÉES VÉRIFIÉES

**Sources :** base de production `portal` (relevé direct le 10 décembre 2026),
code du dépôt sur la branche `main`, `MARKET-RESEARCH-PRELABEL.md` (17 nov. 2026,
sources primaires), `GATEWAY-SUMMARY-2026-12-07.md`, `portal/lib/pricing/facts.ts`,
`portal/lib/billing/promo.ts`, bulletins BCT n° 17 (S1 2026), FIPA 2026.
Tout chiffre ci-dessous est mesuré ou publié ; rien n'est estimé sans que ce soit
écrit.

### Produit

Passerelle LLM (« gateway ») avec une clé API unique, compatible avec les formats
d'API OpenAI (`/v1/chat/completions`, `/v1/responses`) et Anthropic
(`/v1/messages`). Il suffit de changer l'URL de base (`https://api.zaino-ai.com/v1`)
et la clé (préfixe `zn-`). Quatre alias de chat (`fast`, `smart`, `frontier`,
`fable`) et trois alias de récupération (`embed`, `embed-query`, `rerank`) ; aucun
nom d'éditeur n'est exposé, et le moteur derrière un alias peut changer sans
migration côté client.

- Contexte 1 M tokens, sortie max 64 k tokens.
- Endpoints servis : `/v1/chat/completions`, `/v1/messages`, `/v1/responses`,
  `/v1/embeddings`, `/v1/rerank`, `/v1/models`, `/v1/messages/count_tokens`.
- Embeddings : 384 dimensions (contrat publié), 512 tokens par texte, lot de 64,
  0,10 $ par million de tokens. Rerank : 0,05 $ par million, lot de 50.
- **14 outils documentés** sur la page /connect : 6 agents de code et d'édition,
  3 SDK officiels (Python et Node), 4 frameworks et applications, et curl.
- **Aucune limite par minute** : le plafond d'un plan est sa liste de modèles
  autorisés et son allocation de prompts, pas un compteur RPM/TPM. Seules les
  routes de récupération (embeddings, rerank) sont plafonnées à 2 requêtes
  simultanées par clé.
- Outils livrés : CLI `zaino-ai` v4.0.1 (npm), extension VS Code v1.0.1 (.vsix),
  application iOS (App Store), application Android (Google Play), playground web,
  page de statut publique (sonde réelle à chaque chargement), journal des
  modifications.
- Règle de comptage : **1 message envoyé = 1 prompt**. Appels d'outils, relances,
  historique rejoué et requêtes rejouées à l'identique comptent 0. La règle est
  implémentée côté passerelle par hachage du tour humain ; elle est vérifiée sur
  les trois formats de fil.
- Requêtes en échec : jamais facturées, jamais recomptées.
- Confidentialité : TLS ; le contenu des prompts et des réponses n'est pas stocké
  (le registre ne conserve que le nombre de tokens et le coût) ; aucun entraînement
  sur les données clients ; connexion Google/GitHub avec vérification d'e-mail.
- Charge : Postgres, Redis, la passerelle, le portail, l'ordonnanceur, le moteur de
  récupération, le proxy de recherche et le frontal TLS — neuf services sur un
  seul VPS, déploiement par envoi sur `main`.
- Surface logicielle mesurée dans le dépôt : 50 pages, 98 routes API,
  64 migrations à sens unique, 109 fichiers de tests automatisés.

### Offre et prix (en dinars tunisiens)

| Plan | Prix | Prompts/mois | Clés | Modèles |
|---|---|---|---|---|
| **Zaino Pro** | 40 DT/mois | 500 | 5 | fast, smart, frontier + embed, embed-query, rerank |
| **Zaino Max** | 70 DT/mois | 1 000 | 10 | tout Pro + fable |
| **Enterprise** | sur devis | volume négocié | 100 | tous |

- Promotion de décembre : **−20 %** sur les nouveaux abonnements, du 1er au
  31 décembre 2026 (fin le 1er janvier 2027 à 00:00, heure de Tunis). Pro 32 DT,
  Max 56 DT. Appliquée au **premier cycle de facturation seulement** ; le
  renouvellement se fait au tarif catalogue.
- Essai : 3 jours, 50 prompts, 5 clés, sans carte bancaire.
- Prix par prompt (calculé = prix mensuel ÷ prompts) : Pro **0,080 DT** (0,064 DT
  en promo) ; Max **0,070 DT** (0,056 DT en promo).
- Revenu annuel par abonné : Pro **480 DT** (384 DT en promo) ; Max **840 DT**
  (672 DT en promo).

### Tarif public au million de tokens, en dollars

| Alias | Entrée | Sortie | Lecture de cache |
|---|---|---|---|
| fast | 1,00 $ | 5,00 $ | 0,10 $ |
| smart | 3,00 $ | 15,00 $ | 0,30 $ |
| frontier | 15,00 $ | 75,00 $ | 1,50 $ |
| fable | 15,00 $ | 75,00 $ | 1,50 $ |

Ce sont les **tarifs affichés**, pas le coût d'achat. Voir la slide 6.

### Traction mesurée — relevé du 10 décembre 2026

- **Lancement : 15 novembre 2026.** 26 jours de service au 10 décembre,
  **100 % de disponibilité**, aucun jour manqué.
- **147 comptes créés** entre le 12 novembre et le 8 décembre 2026.
- **121 essais gratuits consommés.**
- **18 abonnements payants actifs** : 17 Pro au tarif catalogue, plus 1 Solo
  hérité du barème de novembre (39 DT, plan retiré du catalogue).
- **MRR au tarif catalogue : 680 DT** pour les 17 abonnés Pro. Un abonnement Solo
  hérité, au tarif de novembre et hors catalogue, ajoute 39 DT, soit **719 DT de
  revenu récurrent total**. Hors comptes internes et de test : **480 DT sur
  12 comptes** — c'est ce dernier chiffre que le deck affiche.
- `[À TRANCHER : la liste des 12 comptes « externes » — le calcul exclut par
  filtre les comptes nommés d'après le fondateur et « Zaino AI ». Confirmer
  compte par compte lesquels sont des clients réels et lesquels sont des comptes
  de test ou de proche ; le chiffre de 480 DT en dépend entièrement]`
- Conversion **essai → payant : 14,9 %** (18 / 121) ; inscription → payant :
  12,2 % (18 / 147).
- **7 derniers jours (3 → 10 décembre)** : 5 045 prompts ; **836 millions de
  tokens facturés** (entrée + sortie) ; 797 millions de tokens lus en cache, soit
  **1 633 millions de tokens traités au total**.
- Depuis le premier jour : **2 256 millions de tokens traités.**
- Répartition des 7 derniers jours, par alias — sur le volume total (facturés +
  cache) : frontier **36,6 %**, smart **32,5 %**, fast **30,9 %** ; en nombre de
  prompts : smart **40,7 %**, frontier **35,3 %**, fast **24,0 %**.
- Taux d'échec : **0,10 %** des requêtes (8 réponses 429 sur 8 189 lignes).

### Coûts et marge — ce que le deck a le droit de dire

- Dépense amont des 7 derniers jours, valorisée aux tarifs publics ci-dessus :
  **884,37 $**, soit **0,175 $ par prompt**.
- Revenu par prompt au tarif catalogue : **0,080 DT** (Pro) et 0,070 DT (Max).
- **La marge ne peut pas être calculée et ne doit pas être affichée.** Deux bases
  de coût coexistent dans les documents internes : un achat en gros revendiqué à
  0,20 DT par million de tokens, et les tarifs publics ci-dessus, qui valorisent
  la même semaine à 8 fois plus. Aucune facture amont ne tranche entre les deux.
  `[FACTURE : facture du fournisseur amont, à joindre avant envoi]`

### Marché (calcul par le bas, sources primaires)

- **86 000 emplois** dans le secteur TIC tunisien (FIPA, 2026).
- Part des métiers de développement logiciel : **30 à 45 %** (hypothèse assumée)
  → **26 000 à 39 000 développeurs**, soit environ 32 000.
- Développeurs réellement servables (utilisent déjà une API de modèle et peuvent
  payer en dinars) : **10 à 20 %** → **3 000 à 6 000**.
- Comptes payants à maturité, à 15–25 % de conversion : **600 à 1 000**.
- **ARPU mesuré : 40 DT par mois**, soit 480 DT par an — 12 comptes externes tous
  sur Pro au tarif catalogue, 480 DT exactement.
- **Plafond à maturité : 288 000 à 480 000 DT par an.**
- Contexte vérifié : le secteur TIC représente **11 % du PIB** tunisien ; 2 200
  entreprises TIC ; **1 456 sites marchands actifs** et **10,3 millions de
  paiements en ligne** au premier semestre 2026 (BCT, bulletin n° 17) ;
  **512 000 portefeuilles mobiles actifs** (même source) ; **plus de 1 450
  startups labellisées** et 12 500 emplois directs (communication des 8 ans du
  Startup Act, janvier 2026).

### Concurrence

Un concurrent direct existe en Tunisie et doit être nommé, parce que le jury le
connaît.

| | **Promptix** | **Zaino AI** |
|---|---|---|
| Unité de facturation | crédit prépayé au token | forfait mensuel de prompts |
| Point d'entrée | 5 DT de rechargement | 40 DT par mois, essai 3 jours |
| Catalogue | large (450+ modèles annoncés) | 4 paliers de chat + 3 de récupération |
| Formats d'API | OpenAI et Anthropic | OpenAI et Anthropic |
| Facture en dinars | oui | oui |
| Outil de comptage | consommation au token | 1 message = 1 prompt, appels d'outils offerts |

Positionnement : Zaino ne gagne pas sur le prix d'entrée ni sur la largeur du
catalogue. Il gagne sur **la prévisibilité** (un nombre de messages connu
d'avance, insensible aux appels d'outils d'un agent) et sur **la surface
entreprise** (contrat, facture, compte nommé, journal d'audit). Cette phrase est
la thèse de la slide 11.

### Éligibilité Startup Act

- Statut : **porteur de projet non constitué**, candidature au titre de
  l'**article 4 de la loi 2018-20 (pré-label)** ; conversion en Label après
  constitution, dans les six mois.
- Forme prévue : **SUARL**, capital **1 000 DT** (100 actions de 10 DT).
- Équipe : **1 fondateur à plein temps + 1 co-fondateur**.
- Budget de constitution : 1 885 DT ≈ 608 $ (immatriculation RNE, statuts, timbre,
  publication 400 DT ; frais bancaires et capital versé 1 000 DT ; frais de
  dossier Label 100 DT ; Apple Developer Program 307 DT ; Google Play Console
  78 DT). Aucune ligne en double.
- **La Bourse Startup (12 000 DT) n'est pas demandée et ne doit pas apparaître.**
  Deux conditions statutaires l'excluent : le statut d'étudiant et l'exercice
  d'une autre activité professionnelle.

### Contact

zaino-ai.com · team@zaino-ai.com · WhatsApp et téléphone +216 56 794 578 ·
X/Twitter @zainoai · équipe basée à Tunis, travail à distance.

`[À TRANCHER : adresse du siège — Rades Meliane (Ben Arous) ou Tunis ; les
documents internes se contredisent et le formulaire doit être identique au deck]`

---

## PLAN DES 15 SLIDES (thème S = sombre, C = clair)

### SLIDE 1 — COUVERTURE (S)

Wordmark « ZAINO AI » en 220 px, aligné à gauche à y ≈ 360. Accroche en 48 px :
« Une API. Tous les modèles. Payée en dinars. » Sous-titre 28 px gris :
« Passerelle LLM compatible OpenAI et Anthropic pour les développeurs de Tunisie
et du Maghreb. » Étiquette mono : « DOSSIER DE CANDIDATURE — LABEL STARTUP ACT
TUNISIE · DÉCEMBRE 2026 ». Bas de slide, trois chiffres alignés sur une ligne
filetée (colonnes de 4/12) : **« 1 633 M »** tokens traités en 7 jours ·
**« 26 jours »** de service, 100 % de disponibilité · **« 14,9 % »**
essais → abonnés. À droite : grand « Z » en contour gris 6 %, rognant le bord
(pur décor). Pas de pied de page.

### SLIDE 2 — LE PROBLÈME (S)

Titre : « L'IA de pointe reste difficile à acheter et à budgéter depuis la
Tunisie. » Trois colonnes (4/12 chacune), numéros géants 01/02/03 (160 px,
gris 600) et icône :

01 PAIEMENT — « Cartes internationales souvent inutilisables en devises. » Sous-
texte : « 1 456 sites marchands actifs et 10,3 M de paiements en ligne au S1 2026
(BCT) : le paiement en dinars fonctionne. Ce qui n'existe pas, c'est un moyen de
payer un service d'IA étranger. »

02 BUDGET — « Facturation au token en dollars : coût imprévisible, plafonds et
ralentissements en plein travail. »

03 FRAGMENTATION — « Un compte, une clé et un format par fournisseur. »

Bas : citation de besoin en 32 px italique : « Les développeurs veulent coder,
pas gérer des quotas. » Visuel : trois lignes fines verticales entre les colonnes.

### SLIDE 3 — LA SOLUTION (C)

Titre : « Une clé, une allocation mensuelle de prompts, un compteur auditable. »
Diagramme horizontal en haut (hauteur 260 px) : [Vos outils] → [ZAINO] →
[fast · smart · frontier · fable], boîte centrale pleine noire avec texte blanc,
flèches 2 px. Dessous, trois piliers (4/12) avec icône :

COMPATIBILITÉ — « Formats OpenAI et Anthropic, trois formats de fil sur une seule
URL de base. »

PRÉVISIBILITÉ — « 1 message = 1 prompt. Appels d'outils, relances et historique
rejoué : 0. Les échecs ne sont jamais comptés. »

ACCÈS LOCAL — « Prix en dinars, carte ou virement arrangé, clé délivrée en moins
d'une minute. »

### SLIDE 4 — LE PRODUIT (S)

Titre : « Un changement d'URL, et vos outils tournent sur Zaino. » Gauche (6/12) :
bloc de code mono 24 px, fond #171717, bordure 1 px, coins 4 px, exactement :

```
base_url = "https://api.zaino-ai.com/v1"
api_key  = "zn-…"
model    = "smart"
```

Droite (6/12) : schéma d'architecture en 3 couches empilées : « CLIENTS »
(6 agents de code et d'édition · 3 SDK · 4 frameworks et applications · curl) →
« PASSERELLE ZAINO » (clés zn-, prompts, limites par minute, routage des alias,
registre de consommation) → « MOTEURS » (fast · smart · frontier · fable ·
embed · embed-query · rerank). Pastilles mono des endpoints :
`/v1/chat/completions` · `/v1/messages` · `/v1/responses` · `/v1/embeddings` ·
`/v1/rerank`. Mention : « 1 M tokens de contexte · 64 k en sortie · streaming,
appels d'outils et sortie structurée vérifiés · 14 outils documentés ».

### SLIDE 5 — L'OFFRE ET LES PRIX (C)

Titre : « Trois plans, en dinars, sans mauvaise surprise. » Trois cartes (4/12) :

PRO — **32 DT/mois** (40 DT barré) · 500 prompts · 5 clés · fast, smart, frontier,
embeddings, rerank.
MAX — **56 DT/mois** (70 DT barré) · 1 000 prompts · 10 clés · + fable.
ENTERPRISE — « sur devis » · volume négocié · 100 clés · SSO et API d'audit.

Carte Max en inversé (fond noir, texte blanc) pour la mise en avant. Bandeau mono :
« −20 % SUR LES NOUVEAUX ABONNEMENTS JUSQU'AU 31 DÉC. 2026 · PREMIER CYCLE
SEULEMENT · ESSAI 3 JOURS SANS CARTE ». Mini-graphique à barres horizontales
(hauteur 200 px) « COÛT PAR PROMPT (DT, tarif promo) » : Pro 0,064 · Max 0,056 ;
note « calculé = prix mensuel ÷ prompts ».

### SLIDE 6 — MODÈLE ÉCONOMIQUE (S)

Titre : « On vend des messages prévisibles ; on maîtrise le coût par un compteur
précis. » Gauche (7/12) : graphique à barres groupées « TARIF PUBLIC PAR MILLION
DE TOKENS ($) » : 4 paliers (fast, smart, frontier, fable) × 2 séries (entrée =
gris 400 hachuré, sortie = blanc) ; valeurs : fast 1/5, smart 3/15, frontier
15/75, fable 15/75 ; étiquettes de données visibles. Titre du graphique complété
par la mention « tarif affiché, pas coût d'achat ».

Droite (5/12) : quatre cartes « formule » :

- « Revenu = abonnements mensuels (Pro, Max, Enterprise). ARPU mesuré : 40 DT. »
- « Marge brute = prix du prompt − coût d'inférence par prompt. »
- « Coût d'inférence par prompt : `[FACTURE : à établir depuis la facture amont]` »
- « Marge brute cible, CAC, durée de vie client : `[À TRANCHER : à fixer une fois
  le coût établi]` »

Pied, en 20 px : « Garde-fous : pool mensuel unique, limites par minute et par
clé, comptage uniquement des messages réussis. Aucun chiffre de marge n'est
publié tant que le coût d'achat n'est pas documenté. »

### SLIDE 7 — LE MARCHÉ (C)

Titre : « Un marché de développeurs et d'équipes qui adoptent l'IA plus vite que
leurs moyens de paiement. » Visuel : trois cercles concentriques (TAM/SAM/SOM),
contours noirs 2 px, sans remplissage, étiquettes à droite reliées par filets :

- TAM — « Développeurs et équipes tech, Afrique francophone et MENA : hors
  périmètre chiffré. Aucune source primaire ne publie de total régional fiable. »
- SAM — « Tunisie : 26 000 à 39 000 développeurs, estimés à partir des 86 000
  emplois TIC recensés par la FIPA (2026). »
- SOM — « Tunisie, 12 mois : 3 000 à 6 000 développeurs réellement servables. »

À droite, méthode bottom-up en 3 lignes : « Nombre d'utilisateurs × taux
d'adoption × revenu annuel par abonné », avec l'ARPU mesuré : « 40 DT/mois, soit
480 DT/an ». Plafond à maturité : « 600 à 1 000 comptes payants = 288 000 à
480 000 DT par an ». Segments (icônes) : développeurs et freelances · startups et
PME · agences et ESN · éducation · grands comptes (Enterprise). Pied de source :
« Sources : FIPA 2026 ; hypothèses de conversion assumées à 10–20 % et 15–25 %. »

### SLIDE 8 — TRACTION (S)

Titre : « 1,63 milliard de tokens en sept jours, 100 % de disponibilité depuis le
lancement. » Gauche : chiffre géant **« 1 633 M »** (200 px), légende
« tokens traités, 3 → 10 décembre 2026 », sous-légende « dont 836 M facturés, 797 M
lus en cache ».

Centre : graphique en anneau « RÉPARTITION DES TOKENS PAR PALIER (7 JOURS) » :
frontier 36,6 % (blanc), smart 32,5 % (gris 400), fast 30,9 % (gris 600 hachuré) ;
avec les volumes en étiquette. Le « 1 633 M » au centre de l'anneau. Insight en
28 px : « Smart reste le défaut ; Frontier pèse déjà plus d'un tiers du volume. »

Bas pleine largeur, trois blocs sur une ligne filetée :

- Carte de chaleur d'uptime, 26 carrés pleins sur 364 : « 26 jours à 100 % depuis
  le 15 nov. · aucun jour manqué ».
- Compteurs : **147** comptes créés · **121** essais consommés · **18** abonnés
  payants · **14,9 %** de conversion essai → payant.
- **480 DT** de revenu mensuel récurrent sur **12** comptes externes.

Source en pied : « Registre interne Zaino, relevé du 10 déc. 2026. »

### SLIDE 9 — DISTRIBUTION ET ÉCOSYSTÈME (C)

Titre : « Nous allons là où les développeurs travaillent déjà. » Schéma en étoile :
ZAINO au centre (cercle noir), 8 satellites reliés par filets : CLI (npm) ·
Extension VS Code · App iOS · App Android · Playground web · Documentation
« 14 outils » · Support WhatsApp · Paiement carte ou virement.

À droite : entonnoir « ENTONNOIR PRODUCT-LED » en 4 barres décroissantes
noires/grises : **147** inscriptions (12 nov. → 8 déc.) → **121** essais de
3 jours → **18** abonnés payants. Deux étiquettes de taux entre les barres :
« 82 % » inscriptions → essais, « 14,9 % » essais → payants. Note : « Le canal
principal est le produit : de l'inscription à la première réponse 200 en moins de
dix minutes, sans appel commercial. »

### SLIDE 10 — TECHNOLOGIE, CONFIDENTIALITÉ, FIABILITÉ (S)

Titre : « Une couche d'abstraction qui protège le client des changements de
moteur. » Grille de 6 tuiles (3 × 2, chacune 552 × 300 px) avec icône :

ALIAS STABLES — « On change le moteur derrière un alias sans migration côté
client. »

COMPTEUR FIABLE — « 1 message = 1 prompt, vérifié sur les trois formats de fil.
Seuls les messages réussis sont facturés ; un échec n'écrit aucune ligne au
registre. Taux d'échec mesuré : 0,10 %. »

DONNÉES PRIVÉES — « Contenu des prompts jamais stocké ; pas d'entraînement sur vos
données ; TLS. »

PAIEMENT SÉCURISÉ — « Cartes traitées par un processeur marchand ; Zaino ne
détient aucun numéro de carte. Virement arrangé par WhatsApp pour ceux qui n'ont
pas de carte utilisable à l'étranger. »

CLÉS SÉCURISÉES — « Clé affichée une seule fois ; plafond par liste de modèles et
allocation de prompts, jamais un compteur de requêtes par minute ; connexion
Google/GitHub avec e-mail vérifié. »

DISPONIBILITÉ — « 100 % sur 26 jours ; page de statut publique, sondée à chaque
chargement. »

### SLIDE 11 — CONCURRENCE (C)

Titre : « Nous ne prétendons pas occuper seuls ce créneau. » Gauche (7/12) :
matrice 2 × 2 de 700 × 700 px. Axe X : « Accessibilité locale (paiement en dinars,
virement, support local) » faible → forte. Axe Y : « Prévisibilité du coût
(forfait de prompts vs facturation au token) » faible → forte. Points :
« Zaino » (rond noir plein, haut-droite) ; « Accès direct aux éditeurs » (rond
gris, bas-gauche) ; « Agrégateurs internationaux » (rond gris, milieu-gauche) ;
« Promptix » (rond gris, milieu-droite — paiement local fort, coût au token moins
prévisible). Ne cite aucune marque d'éditeur. Mention en 18 px : « Positionnement
qualitatif, à valider avant envoi. »

Droite (5/12) : tableau comparatif 5 critères × 2 colonnes (Zaino / Alternatives
générales) : Unité de facturation (prompt / token) · Paiement (dinars, carte ou
virement / carte internationale) · Plafond (mensuel connu d'avance / souvent
journalier) · Formats d'API (OpenAI + Anthropic / variable) · Support local
(WhatsApp, Tunis / rare).

### SLIDE 12 — INNOVATION ET POTENTIEL DE CROISSANCE (S)

Titre : « Innovant, scalable, pensé pour la Tunisie puis l'export. » Tableau à
4 lignes (critères du label) :

INNOVATION — « Facturation par message, découplée des tokens et insensible aux
appels d'outils ; alias de modèles stables ; rails de paiement locaux. »

SCALABILITÉ — « Logiciel pur, coût marginal faible, multi-tenant, clés et quotas
par plan. 98 routes API et 64 migrations déjà en production. »

POTENTIEL DE CROISSANCE — « Tunisie → Maghreb → Afrique francophone et MENA ;
Enterprise : contrat, facture, SSO, journal d'audit. »

IMPACT — « Emplois qualifiés et productivité des développeurs locaux.
`[À TRANCHER : chiffres d'impact à documenter — nombre d'emplois visés à 3 ans,
nombre de développeurs formés]` »

Colonne de droite « ÉLIGIBILITÉ », avec cases à cocher :

- ☐ Siège en Tunisie — oui, équipe basée à Tunis.
- ☐ Caractère innovant — oui.
- ☐ Forme juridique — SUARL en cours de constitution, capital 1 000 DT.
- ☐ Date de création — société non encore immatriculée ; candidature au pré-label,
  article 4 de la loi 2018-20.
- ☐ Effectif — 1 fondateur à plein temps, 1 co-fondateur.
- ☐ Chiffre d'affaires — 480 DT de revenu mensuel récurrent, 12 comptes.

Note de bas de slide : « Les critères de forme du label (ancienneté, capital
maximum, effectif maximum) se vérifient sur le texte officiel.
`[À TRANCHER : relever les seuils du décret avant envoi]` »

### SLIDE 13 — L'ÉQUIPE (C)

Titre : « Deux personnes, deux périmètres. » 2 cartes de profil (photo en noir et
blanc, carrée 280 × 280 px, nom en 32 px, rôle en mono 18 px, bio en 2 lignes de
24 px) :

- **Louay Rjili** — Fondateur, ingénieur principal. ISSAT Mateur, université de
  Carthage. Auteur de la passerelle, du compteur et du tableau de bord. A préparé
  et conduit un dossier Startup Act comme CTO d'une autre société.
- **Youssef Chaabene** — Co-fondateur, commercial. Développement commercial et
  relation client.

Dessous : « Conseillers et mentors : `[À TRANCHER : noms, à obtenir avant envoi]` »
· « Recrutements prioritaires : `[À TRANCHER : 2 à 3 postes et leur horizon]` ».

Note : le nombre de fondateurs doit être identique sur le deck, le formulaire et le
CV. `[À TRANCHER : 1 fondateur ou 2 — les documents internes se contredisent]`

### SLIDE 14 — FEUILLE DE ROUTE (S)

Titre : « De la mise en production à l'échelle régionale. » Frise horizontale à
4 jalons sur un filet blanc de 2 px, points pleins pour le réalisé, points vides
pour le futur.

**Réalisé (nov.–déc. 2026)** : lancement le 15 nov. · plans Pro et Max en prompts ·
embeddings et rerank · CLI v3, extension VS Code, applications iOS et Android ·
palier fable · 14 outils documentés · 480 DT de revenu mensuel récurrent.

**Futur, libellés « proposé, à valider »** : T1 2027 — constitution de la SUARL et
passage au Label · T2 2027 — compte marchand et encaissement carte en production
· fin 2027 — premier marché régional, sous condition d'un rail de paiement local.

`[À TRANCHER : objectifs chiffrés par trimestre — comptes payants et revenu,
à fixer sur la base des 18 comptes actuels]`

### SLIDE 15 — CE QUE NOUS DEMANDONS ET CONTACT (S)

Titre : « Obtenir le label Startup Act pour accélérer. » Gauche : « NOTRE
DEMANDE » — le label Startup Act, et quatre points concrets : appui à la
constitution et au compte marchand ; accès à l'API de paiement d'un établissement
agréé par la Banque Centrale dès le matricule fiscal ; exonération de l'impôt sur
les sociétés ; compte en devises pour les achats en dollars.

Centre : anneau « BUDGET DE CONSTITUTION — 1 885 DT » : immatriculation RNE,
statuts et publication 400 DT (21 %) · capital versé et frais bancaires 1 000 DT
(53 %) · frais de dossier Label 100 DT (5 %) · Apple Developer Program 307 DT
(16 %) · Google Play Console 78 DT (4 %). Chaque segment étiqueté directement.

Droite : contact en 28 px (zaino-ai.com, team@zaino-ai.com, WhatsApp et téléphone
+216 56 794 578, @zainoai, Tunis) et QR code vers https://zaino-ai.com (blanc sur
noir, 240 × 240 px).

Dernière ligne en 40 px : « Nous ne demandons pas un rail de contournement. Nous
demandons le rail officiel. »

---

## NOTES DE L'ORATEUR

Pour chaque slide, rédige 60 à 90 mots de notes en français, ton oral, avec la
transition vers la slide suivante.

Contraintes de fond, à respecter dans les notes :

- Slide 1 à 5 : ne prononcer aucun chiffre que la slide ne porte pas.
- Slide 6 : dire à voix haute que le coût d'achat n'est pas encore documenté et que
  la marge sera publiée quand la facture existera. Ne jamais donner un pourcentage.
- Slide 8 : dire la date du relevé. Si une question porte sur la conversion, la
  réponse est 14,9 % sur 121 essais, pas un arrondi flatteur.
- Slide 11 : nommer Promptix sans détour. Le jury le connaît.
- Slide 12 : sur l'éligibilité, dire que la société n'est pas encore constituée et
  que la candidature est déposée au titre du pré-label.
- Toutes les slides : dire « nous » à l'oral, jamais « je », sauf sur la slide 13
  où le fondateur parle de son propre parcours.

---

## CONTRÔLE QUALITÉ AVANT LIVRAISON

- 15 slides exactement, numérotées, tout en français, aucun texte coupé ni
  débordant.
- Contraste maximal, aucun texte sous 18 px, marges de 96 px respectées, éléments
  alignés sur la grille.
- Chaque chiffre présent dans la section « DONNÉES VÉRIFIÉES » ou marqué
  `[À TRANCHER]` / `[FACTURE]`. Aucun nom de marque d'éditeur de modèles, aucun
  logo tiers.
- **Aucun pourcentage de marge, aucun taux de rentabilité, nulle part.** Grep le
  deck sur « marge », « %  » et « rentab » avant export.
- Le nombre de fondateurs, l'adresse du siège et le numéro de téléphone doivent
  être identiques au deck, au formulaire et au CV.
- Liste finale, à la fin de ta réponse, de tous les `[À TRANCHER]` et `[FACTURE]`
  restants, par numéro de slide.

---

## CORRECTIONS APPORTÉES AU BRIEF PRÉCÉDENT

Ces six points étaient faux ou périmés dans le brief d'origine. Ils sont corrigés
ci-dessus ; ne pas les réintroduire.

1. **« 187 M de tokens en 7 jours »** → **1 633 M** (dont 836 M facturés) mesurés
   du 3 au 10 décembre. Le chiffre de 187 M correspond à une semaine antérieure,
   avant le pic de trafic.
2. **« frontier 143 M (76,5 %) »** → **frontier 36,6 %, smart 32,5 %, fast
   30,9 %**. La thèse « les utilisateurs choisissent massivement le palier le plus
   avancé » n'est pas vérifiée : le volume est réparti, et Smart mène en nombre de
   prompts (40,7 %).
3. **« 100 % de disponibilité »** → confirmé, mais sur **26 jours**, pas 364. La
   carte de chaleur doit montrer 26 carrés pleins sur 364.
4. **Plans à trois niveaux** → confirmé (Pro / Max / Enterprise). Les plans Solo,
   Starter, Team et Business de novembre n'existent plus ; ils ne doivent pas
   apparaître.
5. **« 5 clés / 10 clés / 100 clés »** → confirmé contre la base de production.
   Les documents de novembre affichaient 15 et 30 clés : c'est périmé.
6. **Promo −20 %** → confirmée, mais **premier cycle uniquement**. Écrire « jusqu'au
   31 déc. 2026 » sans cette précision promet un prix que le renouvellement ne
   tiendra pas.

Un septième point n'est pas une correction mais une décision à prendre :
**le rail carte tourne en mode test sur la machine de production** au moment de ce
relevé. Le deck ne doit pas affirmer qu'un paiement par carte encaisse aujourd'hui
sans que ce point soit réglé. `[À TRANCHER : basculer le rail carte en production,
ou retirer la mention « clé en moins d'une minute » des slides 3 et 5]`
