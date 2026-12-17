# Guide complet du rapport PFA / PFE en Tunisie
### Structure, dimensions, normes de rédaction et diagrammes UML — avec application au projet Chabaqa

> **Objet de ce document.** Référentiel opérationnel pour rédiger et mettre en forme un rapport de
> Projet de Fin d'Année (PFA) ou de Fin d'Études (PFE) dans une école d'ingénieurs tunisienne.
> Il synthétise les guides officiels publiés par des établissements tunisiens, les modèles LaTeX
> utilisés par les écoles (ESSAI/Carthage, ENSAF), et l'applique au rapport `main.tex` du projet
> **Chabaqa**.
>
> **Avertissement.** Chaque école impose sa charte. En cas de conflit entre ce guide et le guide de
> votre établissement ou les consignes de votre encadrant, **le guide de l'école prime toujours**.
> Les valeurs données ici sont les valeurs les plus répandues, avec leurs variantes documentées.

---

## Table des matières

1. [Sources et périmètre](#1-sources-et-périmètre)
2. [PFA, PFE, stage d'initiation : ce qui change](#2-pfa-pfe-stage-dinitiation--ce-qui-change)
3. [Dimensions et mise en page (tableau de référence)](#3-dimensions-et-mise-en-page)
4. [Structure complète du rapport, dans l'ordre](#4-structure-complète-du-rapport-dans-lordre)
5. [Détail de chaque page liminaire](#5-détail-de-chaque-page-liminaire)
6. [Volume et équilibre des chapitres](#6-volume-et-équilibre-des-chapitres)
7. [Plan détaillé chapitre par chapitre (PFA informatique)](#7-plan-détaillé-chapitre-par-chapitre)
8. [Les diagrammes UML : lesquels, où, comment](#8-les-diagrammes-uml)
9. [Diagrammes prêts à l'emploi pour Chabaqa (Mermaid)](#9-diagrammes-prêts-à-lemploi-pour-chabaqa)
10. [Tableaux, figures, équations, code source](#10-tableaux-figures-équations-code-source)
11. [Citations et bibliographie](#11-citations-et-bibliographie)
12. [Règles de rédaction et pièges fréquents](#12-règles-de-rédaction-et-pièges-fréquents)
13. [Soutenance](#13-soutenance)
14. [Check-list finale avant dépôt](#14-check-list-finale-avant-dépôt)
15. [Application au rapport existant `main.tex`](#15-application-au-rapport-existant-maintex)
16. [Sources consultées](#16-sources-consultées)

---

## 1. Sources et périmètre

Les règles ci-dessous proviennent de documents accessibles publiquement :

| Source | Type | Ce qu'elle fixe |
|---|---|---|
| **ISGIS Sfax** — *Guide de rédaction du rapport de PFE* (Direction des Stages, 11 p.) | Guide officiel d'institut | Structure, marges 2,5/2 cm, Times 12, interligne 1,5, hiérarchie des titres, numérotation par chapitre, ~60 pages |
| **ISEAHM Mahdia** — *Tutoriel de rédaction et présentation du PFE 2025-2026* (59 p.) | Guide officiel d'institut | Ordre des pages, 35–45 pages, marges 2 cm + reliure 0,5, résumés trilingues, APA 7, plagiat ≤ 12 %, dépôt en 4 exemplaires |
| **ENSAF Fès** — *Guide de rédaction* + classe `ensaf.cls` (modèle LaTeX public) | Charte d'école d'ingénieurs | 30–40 p. (PFA 4A), 50–70 p. (PFE 5A), Times 12, interligne 1,5, numérotation `Nc.No` |
| **ESSAI / Université de Carthage** — modèle LaTeX `rapport.tex` (GitHub + Overleaf) | Modèle d'école tunisienne | Page de garde avec jury à 5 rôles, rapport `extreport` 12 pt |
| **UNIMED / usages universitaires tunisiens** | Usage constant | A4, recto, Times New Roman 12, justifié, pagination en bas, romain puis arabe |

**Ce que ces sources montrent.** Il n'existe pas *une* norme nationale unique : il existe un
**socle commun très stable** (A4, Times 12, interligne 1,5, justifié, marges 2–2,5 cm, pagination
romaine puis arabe, structure en 4–5 chapitres) et des **variantes locales** (largeur des marges,
nombre de pages, présence du jury sur la page de garde, style de bibliographie).

---

## 2. PFA, PFE, stage d'initiation : ce qui change

| | **Stage d'initiation** | **PFA — Projet de Fin d'Année** | **PFE — Projet de Fin d'Études** |
|---|---|---|---|
| Niveau typique | 1re année cycle ingénieur (3A) | 2e année (4A) ou dernière année de licence | 3e année (5A), diplôme d'ingénieur |
| Durée du stage | 1 mois | 1 à 2 mois (souvent juillet–août) | 4 à 6 mois (souvent février–juillet) |
| Nature du travail | Observation, découverte | Contribution réelle mais encadrée ; périmètre limité | Projet complet : conception + réalisation + validation + déploiement |
| Volume du rapport | 15–25 p. | **30–45 p.** (hors annexes) | **50–70 p.** (hors annexes) |
| Chapitres | 2–3 | **3–4** | **4–5** |
| Jury | Encadrant | Encadrant + 1–2 examinateurs | Président, rapporteur, examinateur(s), encadrants |
| Attendu technique | Compréhension | Un module fonctionnel, testé, documenté | Système complet, mesuré, déployé |

**Repère pratique.** Un PFA d'ingénieur bien calibré fait **40 à 55 pages** de corps (hors annexes),
avec **4 chapitres équilibrés** de 8 à 12 pages chacun. En dessous de 30 pages, le jury suspecte un
travail trop mince ; au-delà de 70, le rapport n'est plus lu en entier.

---

## 3. Dimensions et mise en page

### 3.1 Tableau de référence

| Paramètre | Valeur recommandée | Variantes documentées | Remarque |
|---|---|---|---|
| **Papier** | A4 portrait (210 × 297 mm) | — | Recto seul si dépôt papier |
| **Marges haut / bas** | 2,5 cm | 2,0 cm (ISEAHM, ENSAF) | |
| **Marge gauche** | 3,0 cm | 2,5 cm + reliure 0,5 cm (ENSAF, ISEAHM) | La reliure consomme 5–10 mm |
| **Marge droite** | 2,5 cm | 2,0 cm | |
| **Reliure** | 0,5 cm ajoutés à gauche | — | Jamais moins |
| **Police du corps** | Times New Roman 12 pt | Latin Modern / NewTX (équivalent Times en LaTeX) | Pas de Courier, pas de police fantaisie |
| **Interligne** | 1,5 | Simple pour TOC, listes, résumés, bibliographie, notes | |
| **Justification** | Justifié à gauche et à droite | — | Césure française activée |
| **Retrait de paragraphe** | 1,0–1,5 em sur la première ligne | 0 + espace 6 pt entre paragraphes | Choisir **l'un ou l'autre**, jamais les deux |
| **Espacement paragraphes** | 6 pt avant/après | 0 si retrait utilisé | |
| **Titres** | Voir 3.2 | — | Jamais de titre en bas de page |
| **Pagination** | Bas de page, centrée ou à droite | Bas à droite (ENSAF), bas centré (ISGIS) | |
| **Numérotation** | Romaine (i, ii, iii…) pour les liminaires, arabe (1, 2, 3…) dès l'introduction | — | La page de garde n'est jamais numérotée |
| **En-tête** | Titre du chapitre courant (gauche) + numéro (droite) | Souvent masqué sur la page de titre de chapitre | Filet fin 0,4 pt |
| **Couleur** | Noir et blanc / niveaux de gris | Couleur tolérée si lisible en N&B | Figures en niveaux de gris obligatoires pour l'impression |
| **Impression** | Recto, papier blanc 80 g minimum | — | |

### 3.2 Hiérarchie typographique des titres

| Niveau | Taille | Style | Espacement avant / après | Numérotation |
|---|---|---|---|---|
| Titre de chapitre | 16–18 pt | Gras, souvent petites capitales | 24 / 24 pt, saut de page | `Chapitre 1` |
| Section (niveau 1) | 16 pt | Gras | 12 / 12 pt | `1.1` |
| Sous-section (niveau 2) | 14 pt | Gras | 6 / 6 pt | `1.1.1` |
| Sous-sous-section (niveau 3) | 12 pt | Gras | 3 / 3 pt | `1.1.1.1` |
| Paragraphe nommé | 12 pt | Italique | 0 / 0 | `a)`, `b)` |

Règles associées :
- **Jamais de soulignement** (remplacé par gras ou italique).
- **Jamais de titre seul en bas de page** : `\needspace{5\baselineskip}` en LaTeX, « Paragraphe solidaire » dans Word.
- Ponctuation : espace insécable **avant** `: ; ? ! %` et **après** `. ,`.
- Guillemets français : `« texte »` avec espaces insécables.

### 3.3 En-tête et pied de page

```
┌──────────────────────────────────────────────────────────────┐
│ 1.2. Modèle de données                        CHABAQA       │  ← en-tête 10 pt, filet 0,4 pt
│                                                              │
│                     corps du texte                           │
│                                                              │
│                          17                                  │  ← pied de page
└──────────────────────────────────────────────────────────────┘
```

- Page de titre de chapitre : en-tête **masqué**, pied conservé.
- Annexes : pagination locale (`A-1`, `A-2`…) ou continue.

### 3.4 Équivalent LaTeX exact

```latex
\documentclass[12pt,a4paper,oneside]{report}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage[french]{babel}
\usepackage{newtxtext,newtxmath}          % Times vectoriel
\usepackage[a4paper,top=2.5cm,bottom=2.5cm,left=3.0cm,right=2.5cm,
            headsep=0.7cm,footskip=1.1cm]{geometry}
\usepackage{setspace}
\onehalfspacing
\setlength{\parindent}{1.5em}
\setlength{\parskip}{0.15em}
```

---

## 4. Structure complète du rapport, dans l'ordre

### 4.1 Ordre canonique

| # | Élément | Obligatoire | Pagination | Remarque |
|---|---|---|---|---|
| 1 | Page de garde | **Oui** | Non numérotée | Modèle officiel de l'école |
| 2 | Page blanche / mention confidentialité | Selon école | Non | Parfois QR code anti-plagiat |
| 3 | Dédicace | Facultatif | Romaine | 1 page, sobre |
| 4 | Remerciements | **Oui** | Romaine | 1 page |
| 5 | Résumé français + mots-clés | **Oui** | Romaine | 150–300 mots |
| 6 | Abstract anglais + keywords | **Oui** | Romaine | Même contenu |
| 7 | Résumé en anglais + keywords (doublon éventuel) | Selon école | Romaine | Voir §5.4 |
| 8 | Sommaire / Table des matières | **Oui** | Romaine | Généré automatiquement |
| 9 | Liste des figures | Si figures | Romaine | 1 page séparée |
| 10 | Liste des tableaux | Si tableaux | Romaine | 1 page séparée |
| 11 | Liste des abréviations / sigles | Si acronymes | Romaine | Ordre alphabétique |
| 12 | Glossaire / notations | Facultatif | Romaine | Termes techniques |
| 13 | **Introduction générale** | **Oui** | **Romain : 1** | 1–2 pages maximum |
| 14 | **Chapitres (corps)** | **Oui** | Romain | 3–5 chapitres |
| 15 | **Conclusion générale** | **Oui** | Arabe | 2–3 pages |
| 16 | Bibliographie / Références | **Oui** | Arabe ou locale | APA 7 ou IEEE numérique |
| 17 | Annexes | Facultatif | Locale (A-1…) | Jamais indispensables à la compréhension |
| 18 | 4e de couverture (résumés trilingues) | Selon école | Non | ISEAHM : 3 langues, 5 mots-clés max |

### 4.2 Ce qui ne se fait pas

- Mettre les remerciements **après** le sommaire.
- Numéroter la page de garde.
- Commencer la pagination arabe avant l'introduction.
- Mettre un résultat ou une conclusion dans l'introduction.
- Introduire un élément nouveau dans la conclusion.
- Mettre une annexe indispensable à la compréhension du corps.
- Utiliser « voir figure ci-dessous » au lieu de « voir figure 3.2 ».

---

## 5. Détail de chaque page liminaire

### 5.1 Page de garde

Contenu minimal, dans l'ordre :

```
RÉPUBLIQUE TUNISIENNE
MINISTÈRE DE L'ENSEIGNEMENT SUPÉRIEUR ET DE LA RECHERCHE SCIENTIFIQUE
UNIVERSITÉ DE ………………
ÉCOLE ………………                       [logo école]   [logo entreprise]
Département ……………… — Filière ………………

RAPPORT DE PROJET DE FIN D'ANNÉE
Cycle d'ingénieur en ………………, …e année

                    TITRE DU PROJET
     (sous-titre explicatif en une ligne, sans abréviation)

Réalisé par :                        Encadré par :
Prénom NOM (classe)                  M. … (encadrant académique, grade)
                                     M. … (encadrant professionnel, fonction)

Jury :
Président      : ………………
Rapporteur     : ………………
Examinateur    : ………………

Année universitaire 20xx–20yy
```

Règles :
- **Aucune abréviation dans le titre.**
- Le titre doit être **spécifique** : « Conception et réalisation d'une plateforme de communautés
  payantes et d'apprentissage en ligne » est bon ; « Plateforme web » ne l'est pas.
- Logos en haute résolution (≥ 300 dpi), alignés sur une même ligne de base.
- Si l'école fournit un `.docx` ou un `.tex` officiel : **ne pas le redessiner**, le remplir.

### 5.2 Dédicace

- 1 page, 5 à 10 lignes, centrée verticalement et horizontalement.
- Pas de formules creuses : un fait précis par personne.
- Facultative ; si elle est présente, elle précède les remerciements.

### 5.3 Remerciements

Ordre protocolaire habituel :
1. L'école / le directeur de l'école.
2. L'encadrant académique (ce qu'il a corrigé, orienté, exigé).
3. L'encadrant professionnel et l'entreprise d'accueil.
4. L'équipe technique / les collègues (faits précis).
5. La famille, sobrement.

À éviter : « Je remercie Dieu », listes interminables, superlatifs vides, fautes de frappe (page très lue).

### 5.4 Résumé / Abstract

| | Français | English |
|---|---|---|
| Longueur | 150–300 mots | 150–300 mots |
| Mots-clés | 3–5 | 3–5 (keywords) |
| Contenu | Objectif · problème · méthode · résultats · conclusion | Idem |
| Police | Times 12 | Times 12 |

Le résumé est **le passage le plus lu** : il doit tenir seul. Il ne contient ni citation, ni
renvoi à une figure, ni abréviation non définie.

### 5.5 Sommaire, listes

- Table des matières générée automatiquement (styles Word / `\tableofcontents`), profondeur 3 niveaux.
- Liste des figures et liste des tableaux : numéro, **titre complet non abrégé**, page.
- Abréviations : tableau à deux colonnes, ordre alphabétique, définies à leur **première** apparition
  dans le texte sous la forme « Réseau de neurones artificiels (RNA) ».

---

## 6. Volume et équilibre des chapitres

### 6.1 Répartition cible pour un PFA de 45 pages

| Partie | Pages | % |
|---|---|---|
| Liminaires (non numérotées) | 6–8 | — |
| Introduction générale | 1,5–2 | 4 % |
| Chapitre 1 — Contexte et cadrage | 7–8 | 17 % |
| Chapitre 2 — Analyse, besoins, spécifications | 8–9 | 19 % |
| Chapitre 3 — Conception | 10–12 | 24 % |
| Chapitre 4 — Réalisation | 10–12 | 24 % |
| Chapitre 5 — Tests, validation, exploitation | 6–8 | 15 % |
| Conclusion générale | 2 | 4 % |
| Bibliographie + annexes | hors quota | — |

**Règle d'or.** Un chapitre qui fait moins de 5 pages ou plus de 15 pages est déséquilibré : le jury
le remarque immédiatement. La conception et la réalisation doivent représenter **la moitié** du rapport.

### 6.2 Où va le contenu quand on manque de place

| Contenu | Corps | Annexe |
|---|---|---|
| Code source d'un module complet | non | oui |
| Extraits de code (≤ 20 lignes) | oui | — |
| Modèle de données complet (80 tables) | extrait | oui, complet |
| Jeux de données bruts | non | oui |
| Captures d'écran secondaires | 2–3 | oui |
| Diagrammes de séquence détaillés | 2–3 | les autres |
| Procédures d'installation | non | oui |
| Résultats de tests complets | synthèse | oui |

---

## 7. Plan détaillé chapitre par chapitre

> Plan type pour un PFA/PFE **informatique / génie logiciel**. Chaque chapitre commence par un
> paragraphe d'introduction et se termine par une conclusion partielle qui annonce le suivant.

### Chapitre 1 — Contexte, problématique et choix technologiques (7–9 p.)

1.1 L'organisme d'accueil
- Fiche d'identité : raison sociale, secteur, effectif, organigramme, missions.
- Position du stage dans l'organigramme.
- Ne pas recopier la plaquette commerciale : 1 page maximum.

1.2 Contexte et problématique
- Le problème métier, chiffré si possible (« trois outils, trois comptes, trois vérités »).
- Étude de l'existant : 2–4 solutions concurrentes, **tableau comparatif** sur des critères explicites.
- Limites de l'existant → besoins non couverts.
- Formulation de la problématique en **une phrase interrogative**.

1.3 Objectifs et périmètre
- Objectif général + 3 à 5 objectifs spécifiques, **mesurables**.
- Ce qui est **hors périmètre** (essentiel : protège le jury et vous).

1.4 Démarche et planification
- Méthodologie (Scrum, cycle en V, prototypage) **justifiée**.
- Diagramme de Gantt prévisionnel (8–10 semaines, 5–7 lots).
- Diagramme de Gantt réel si l'écart est instructif.

1.5 Choix technologiques
- Tableau : technologie · version · rôle · justification · alternative écartée.
- Pas de « j'ai choisi React parce que c'est populaire » : lier chaque choix à une contrainte.

1.6 Conclusion partielle

### Chapitre 2 — Acteurs, besoins et spécifications (8–10 p.)

2.1 Identification des acteurs
- Acteurs humains (visiteur, apprenant, créateur, staff, admin) + acteurs techniques.
- Tableau acteur · périmètre · droits.

2.2 Besoins fonctionnels
- Tableau : ID · besoin · priorité (Must/Should/Could) · acteur initiateur.
- 15 à 25 besoins maximum, regroupés par domaine.

2.3 Besoins non fonctionnels
- Performance, sécurité, disponibilité, accessibilité, i18n, RGPD/INPDP, maintenabilité.
- Chaque exigence avec une **cible chiffrée** (ex. p95 < 300 ms, dispo 99,5 %).

2.4 Cas d'utilisation
- Diagramme global (≤ 12 cas) + tableau des cas.
- 6 à 10 fiches de cas détaillées : acteur, précondition, scénario nominal (5–7 étapes),
  scénarios alternatifs, postcondition.
- Matrice de traçabilité besoin → cas d'utilisation → module.

2.5 Maquettes / wireframes
- 3 à 5 écrans clés annotés (pas de captures finales ici : elles vont au chapitre 4).

2.6 Conclusion partielle

### Chapitre 3 — Conception (10–12 p.)

3.1 Architecture globale
- Vue en couches (navigateur / interface / API / données) ou C4 (contexte, conteneurs, composants).
- Justification des frontières : pourquoi un monolithe modulaire, pourquoi ces domaines.

3.2 Découpage en domaines / modules
- Tableau domaine · responsabilité · dépendances.
- Règle de dépendance (sens unique, pas de cycle).

3.3 Modèle de données
- MCD / diagramme de classes persistant (extrait : 8–12 entités clés).
- Contraintes : unicité, index, intégrité référentielle, soft delete.
- Tableau des schémas par paquet si volumineux.

3.4 Contrat d'API
- Conventions (REST, versioning, pagination, erreurs).
- Tableau : route · méthode · permission · effet · codes de retour.
- Extrait OpenAPI/Swagger éventuel.

3.5 Diagrammes de séquence
- 2 à 4 scénarios critiques : authentification, paiement → accès, progression, notification.
- Un diagramme = un scénario nominal + les erreurs majeures.

3.6 Sécurité et permissions
- Modèle de rôles (RBAC/ABAC), matrice permission × rôle.
- Points de contrôle : où la décision est prise, comment elle est testée.

3.7 Architecture de l'interface
- Arborescence des routes, gestion d'état, rendu serveur/client, i18n/RTL.

3.8 Topologie de déploiement
- Diagramme de déploiement : conteneurs, réseau, volumes, reverse proxy, TLS.
- Environnements dev / staging / prod.

3.9 Conclusion partielle

### Chapitre 4 — Réalisation (10–12 p.)

4.1 Environnement de développement
- Versions, outils, gestion de versions, conventions de code.
- Ne pas lister 40 extensions VSCode : ce qui a un impact.

4.2 Réalisation par module
- Pour chaque module : rôle, écran, points techniques, 1 extrait de code significatif.
- 5 à 8 modules maximum.
- Captures d'écran **recadrées, anonymisées**, légendées, référencées dans le texte.

4.3 Points techniques difficiles
- 2 à 4 problèmes réels : symptôme → diagnostic → solution → leçon.
- C'est ici que se joue la crédibilité technique du rapport.

4.4 Intégrations externes
- Paiement, e-mail, stockage objet, recherche, IA : contrat, idempotence, gestion d'erreur.

4.5 Déploiement et automatisation
- Pipeline CI/CD, étapes, garde-fous, rollback.

4.6 Difficultés rencontrées
- Techniques et organisationnelles, avec la correction apportée.
- Ne pas transformer cette section en liste de plaintes.

4.7 Conclusion partielle

### Chapitre 5 — Tests, validation et exploitation (6–8 p.)

5.1 Stratégie de test
- Pyramide : unitaire / intégration / bout en bout / performance.
- Outils, seuils, ce qui est bloquant en CI.

5.2 Tests unitaires et d'intégration
- Tableau : domaine · tests écrits · exécutés · couverture.
- 1 exemple de test représentatif (pas 30).

5.3 Tests de bout en bout
- Scénarios utilisateur, navigateurs, mobile.
- Résultats : passés / échoués / non exécutés, avec la raison.

5.4 Résultats mesurés
- Latence, débit, couverture, taille de bundle, consommation mémoire.
- **Toujours** : protocole de mesure + environnement + date.
- Graphiques honnêtes (échelle log si nécessaire, jamais d'axe tronqué sans mention).

5.5 Sécurité
- Analyse des risques (OWASP Top 10), mesures, tests.

5.6 Exploitation et supervision
- Métriques, logs, alertes, sauvegardes, procédures d'incident.

5.7 Incidents et défauts corrigés
- 2 à 4 cas réels : détection → impact → correction → prévention.

5.8 Conclusion partielle

### Conclusion générale (2–3 p.)

1. Rappel de la problématique et des objectifs.
2. Réponse objective : objectifs tenus / partiellement tenus / non tenus, **avec les preuves**.
3. Apports personnels et techniques.
4. Limites assumées (mesurées, pas cachées).
5. Perspectives : 3 axes maximum, chacun avec sa première étape concrète.

---

## 8. Les diagrammes UML

### 8.1 Quel diagramme dans quel chapitre

| Diagramme UML | Chapitre | Quantité | Rôle |
|---|---|---|---|
| Cas d'utilisation (global) | 2 | 1 | Périmètre fonctionnel |
| Cas d'utilisation (détaillé) | 2 | 0–2 | Un domaine complexe |
| Activité / flowchart | 1–2 | 1–2 | Démarche, parcours métier |
| Classes (ou MCD) | 3 | 1 (+ extraits) | Modèle de données |
| Objets | 3 | rare | Exemple d'état |
| Séquence | 3 | 2–4 | Interactions critiques |
| Communication | 3 | rare | Alternative à la séquence |
| État-transition | 3–4 | 1–2 | Cycle de vie (abonnement, commande) |
| Composants | 3 | 1 | Découpage logiciel |
| Déploiement | 3 | 1 | Topologie d'exécution |
| Paquetages | 3 | 0–1 | Organisation du code |
| Gantt (hors UML) | 1 | 1–2 | Planification |

### 8.2 Règles de qualité d'un diagramme

- **Un diagramme = une idée.** Si la légende a besoin de trois phrases, découper.
- **≤ 12 éléments** par diagramme (acteurs, classes, messages). Au-delà : extrait.
- **Lisible à 100 %** en noir et blanc, imprimé en A4.
- Légende **sous** la figure, numérotée `Figure 3.4`, référencée dans le texte avant.
- Source indiquée si le diagramme est adapté d'un ouvrage (`Source : adapté de [12]`).
- Vectoriel (PDF/SVG) : jamais une capture PNG d'un diagramme.
- Cohérence des noms avec le texte et le code (même casse, mêmes termes).

### 8.3 Boîte à outils

| Besoin | Outil | Sortie |
|---|---|---|
| Diagrammes UML rapides | **PlantUML** | PNG/SVG/PDF |
| Diagrammes intégrés au Markdown/GitHub | **Mermaid** | SVG |
| Édition manuelle fine | **draw.io / diagrams.net** | SVG/PDF |
| Diagrammes LaTeX natifs | **TikZ** | PDF vectoriel |
| MCD Merise | **JMerise / Looping / draw.io** | PNG/PDF |
| Maquettes | **Figma / Penpot** | PNG |

Pour un rapport LaTeX : privilégier **TikZ** (aucune dépendance externe) ou des exports **PDF**.

---

## 9. Diagrammes prêts à l'emploi pour Chabaqa

> Les diagrammes ci-dessous sont écrits en **Mermaid** (rendu GitHub, VS Code, Obsidian, mermaid.live).
> Ils reflètent l'architecture réelle du dépôt : NestJS 11 + MongoDB (82 schémas), Next.js 15,
> Redis, MinIO, Meilisearch, 846 routes, 11 domaines.

### 9.1 Diagramme de Gantt (chapitre 1)

```mermaid
gantt
    title Planification du PFA — 10 semaines
    dateFormat  YYYY-MM-DD
    axisFormat  S%W

    section Cadrage
    Découverte entreprise et dépôt        :a1, 2026-07-01, 7d
    Étude de l'existant et besoins        :a2, after a1, 7d

    section Conception
    Architecture et modèle de données     :b1, after a2, 10d
    Contrats d'API et maquettes           :b2, after b1, 7d

    section Réalisation
    Back-end : auth, communautés, commerce:b3, after b2, 14d
    Front-end : assistants, dashboards    :b4, after b3, 12d
    Temps réel et internationalisation    :b5, after b4, 7d

    section Qualité
    Tests unitaires et E2E                :c1, after b5, 7d
    Supervision et déploiement            :c2, after c1, 5d

    section Rédaction
    Rédaction du rapport                  :d1, 2026-07-20, 30d
    Relecture et dépôt                    :d2, after c2, 5d
```

### 9.2 Cas d'utilisation global (chapitre 2)

```mermaid
flowchart LR
    Visiteur([Visiteur])
    Apprenant([Apprenant])
    Createur([Créateur])
    Staff([Staff communauté])
    Admin([Administrateur])

    subgraph Chabaqa
        UC1([S'inscrire / se connecter])
        UC2([Rejoindre une communauté])
        UC3([Suivre un cours])
        UC4([Publier du contenu])
        UC5([Gérer les membres et rôles])
        UC6([Acheter / s'abonner])
        UC7([Animer et notifier])
        UC8([Superviser la plateforme])
        UC9([Gérer les paiements et reversements])
    end

    Visiteur --> UC1
    Visiteur --> UC2
    Apprenant --> UC1
    Apprenant --> UC3
    Apprenant --> UC6
    Createur --> UC4
    Createur --> UC5
    Createur --> UC7
    Createur --> UC9
    Staff --> UC5
    Staff --> UC7
    Admin --> UC8
    Admin --> UC5
```

### 9.3 Diagramme de classes — modèle métier (chapitre 3)

```mermaid
classDiagram
    class User {
        +ObjectId id
        +string email
        +string passwordHash
        +Role role
        +boolean emailVerified
    }
    class Community {
        +ObjectId id
        +string slug
        +string name
        +ObjectId ownerId
        +boolean isPaid
    }
    class Membership {
        +ObjectId id
        +ObjectId userId
        +ObjectId communityId
        +MembershipRole role
        +MembershipStatus status
    }
    class Course {
        +ObjectId id
        +ObjectId communityId
        +string title
        +CourseStatus status
    }
    class Lesson {
        +ObjectId id
        +ObjectId courseId
        +string title
        +int order
    }
    class Enrollment {
        +ObjectId id
        +ObjectId userId
        +ObjectId courseId
        +EnrollmentStatus status
    }
    class Progression {
        +ObjectId id
        +ObjectId userId
        +ObjectId lessonId
        +int positionSeconds
        +boolean completed
    }
    class Product {
        +ObjectId id
        +ObjectId creatorId
        +string title
        +decimal priceDT
    }
    class Order {
        +ObjectId id
        +ObjectId buyerId
        +ObjectId creatorId
        +decimal amountDT
        +OrderStatus status
    }
    class Payment {
        +ObjectId id
        +ObjectId orderId
        +string provider
        +string providerRef
        +PaymentStatus status
    }
    class Subscription {
        +ObjectId id
        +ObjectId userId
        +ObjectId planId
        +SubscriptionStatus status
        +date currentPeriodEnd
    }
    class Wallet {
        +ObjectId id
        +ObjectId creatorId
        +decimal balanceDT
    }
    class Payout {
        +ObjectId id
        +ObjectId creatorId
        +decimal amountDT
        +PayoutStatus status
    }

    User "1" --> "*" Membership
    Community "1" --> "*" Membership
    Community "1" --> "*" Course
    Course "1" --> "*" Lesson
    User "1" --> "*" Enrollment
    Course "1" --> "*" Enrollment
    Lesson "1" --> "*" Progression
    User "1" --> "*" Progression
    User "1" --> "*" Order : achète
    Product "1" --> "*" Order
    Order "1" --> "1" Payment
    User "1" --> "*" Subscription
    User "1" --> "1" Wallet
    Wallet "1" --> "*" Payout
```

### 9.4 Diagramme d'états — cycle de vie d'un abonnement (chapitre 3)

```mermaid
stateDiagram-v2
    [*] --> Essai
    Essai --> Actif : paiement confirmé
    Essai --> Expiré : fin d'essai sans paiement
    Actif --> EnRetard : échec de prélèvement
    EnRetard --> Actif : paiement régularisé
    EnRetard --> Suspendu : 3 échecs consécutifs
    Suspendu --> Actif : régularisation
    Actif --> Résilié : demande du membre
    Suspendu --> Résilié : demande du membre
    Résilié --> [*]
    Expiré --> [*]
```

### 9.5 Séquence — paiement puis ouverture d'accès (chapitre 3)

```mermaid
sequenceDiagram
    autonumber
    actor A as Apprenant
    participant F as Interface Next.js
    participant API as API NestJS
    participant P as Stripe
    participant DB as MongoDB
    participant Q as File BullMQ

    A->>F: Clique sur « Acheter »
    F->>API: POST /commerce/checkout
    API->>DB: Crée Order (status=pending, idempotencyKey)
    API->>P: Crée la session Checkout
    P-->>API: URL de paiement
    API-->>F: { checkoutUrl }
    F-->>A: Redirection Stripe

    A->>P: Saisit la carte et paie
    P->>API: Webhook payment_intent.succeeded (signé)
    API->>API: Vérifie la signature et l'idempotence
    API->>DB: Order → paid, crée Entitlement
    API->>Q: Publie « accès ouvert »
    Q->>DB: Crée Membership / Enrollment
    API-->>P: 200 OK
    A->>F: Retour sur la communauté
    F->>API: GET /community/:slug
    API->>DB: Vérifie Entitlement
    API-->>F: Contenu autorisé
```

### 9.6 Séquence — enregistrement d'une progression (chapitre 3)

```mermaid
sequenceDiagram
    autonumber
    actor A as Apprenant
    participant F as Lecteur vidéo
    participant API as API NestJS
    participant DB as MongoDB

    loop Toutes les 15 s
        F->>API: PATCH /learning/progression/:lessonId
        API->>API: Valide DTO et droits
        API->>DB: Upsert (userId, lessonId) — idempotent
        DB-->>API: Document
        API-->>F: 200 { positionSeconds }
    end
    A->>F: Leçon terminée
    F->>API: PATCH /learning/progression/:lessonId { completed: true }
    API->>DB: completed=true, completedAt=now
    API->>DB: Recalcule la progression du cours
    API-->>F: { courseProgress: 87 }
```

### 9.7 Diagramme d'activité — onboarding d'un créateur (chapitre 2)

```mermaid
flowchart TD
    Start([Créateur arrive]) --> Signup[Créer un compte]
    Signup --> Verify{Email vérifié ?}
    Verify -- Non --> Mail[Envoyer le lien de vérification]
    Mail --> Verify
    Verify -- Oui --> Wizard[Assistant de création]
    Wizard --> Type{Type de communauté}
    Type -- Gratuite --> Free[Configurer l'accès libre]
    Type -- Payante --> Paid[Choisir un plan et un prix]
    Free --> Brand[Logo, couleurs, description]
    Paid --> Brand
    Brand --> Content[Ajouter un premier cours]
    Content --> Publish{Publier ?}
    Publish -- Non --> Draft[Sauvegarder en brouillon]
    Draft --> Publish
    Publish -- Oui --> Review[Vérification automatique]
    Review --> Live([Communauté en ligne])
```

### 9.8 Diagramme de composants (chapitre 3)

```mermaid
flowchart TB
    subgraph Client
        Browser[Navigateur]
    end
    subgraph Frontend["Interface — Next.js 15"]
        Pages[Pages et composants serveur]
        ProxyAPI[Routes API locales]
        SocketClient[Client Socket.IO]
    end
    subgraph Backend["API — NestJS 11"]
        Guards[Gardes et permissions]
        Domains[11 domaines métier]
        Jobs[Ordonnanceur et files BullMQ]
        SocketGW[Passerelle temps réel]
    end
    subgraph Infra["Infrastructure"]
        Mongo[(MongoDB 7)]
        Redis[(Redis)]
        MinIO[(MinIO S3)]
        Meili[(Meilisearch)]
        Clam[ClamAV]
    end
    subgraph Externe
        Stripe[Stripe]
        Mail[SMTP]
        Sentry[Sentry / OTLP]
    end

    Browser --> Pages
    Pages --> ProxyAPI
    Pages --> SocketClient
    ProxyAPI --> Guards
    Guards --> Domains
    Domains --> Mongo
    Domains --> Redis
    Domains --> MinIO
    Domains --> Meili
    Domains --> Clam
    Domains --> Stripe
    Jobs --> Redis
    SocketGW --> Redis
    Domains --> Mail
    Domains --> Sentry
    SocketClient --> SocketGW
```

### 9.9 Diagramme de déploiement (chapitre 3)

```mermaid
flowchart LR
    subgraph Internet
        U[Utilisateur]
    end
    subgraph VPS["Serveur Linux — Docker Compose"]
        NG[Nginx / reverse proxy<br/>TLS]
        FE[Frontend Next.js<br/>:8080]
        BE[Backend NestJS<br/>:3000]
        MO[(MongoDB rs0<br/>:27017)]
        RE[(Redis<br/>:6379)]
        MI[(MinIO<br/>:9000)]
        ME[(Meilisearch<br/>:7700)]
        CA[ClamAV<br/>:3310]
        PR[Prometheus]
        GR[Grafana]
        AM[Alertmanager]
    end
    subgraph Externe
        ST[Stripe API]
        SM[SMTP]
    end

    U -->|HTTPS 443| NG
    NG -->|/| FE
    NG -->|/api| BE
    FE -->|REST| BE
    BE --> MO
    BE --> RE
    BE --> MI
    BE --> ME
    BE --> CA
    BE --> ST
    BE --> SM
    PR --> BE
    PR --> FE
    GR --> PR
    PR --> AM
```

### 9.10 Modèle entité-association (MCD simplifié, chapitre 3)

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : possede
    COMMUNITY ||--o{ MEMBERSHIP : accueille
    COMMUNITY ||--o{ COURSE : publie
    COURSE ||--o{ LESSON : contient
    USER ||--o{ ENROLLMENT : suit
    COURSE ||--o{ ENROLLMENT : enregistre
    LESSON ||--o{ PROGRESSION : trace
    USER ||--o{ ORDER : achete
    PRODUCT ||--o{ ORDER : concerne
    ORDER ||--|| PAYMENT : reglee_par
    USER ||--o{ SUBSCRIPTION : souscrit
    USER ||--|| WALLET : dispose
    WALLET ||--o{ PAYOUT : verse
    COMMUNITY ||--o{ POST : heberge
    USER ||--o{ POST : redige

    USER {
        ObjectId id
        string email
        string role
    }
    COMMUNITY {
        ObjectId id
        string slug
        string name
        boolean isPaid
    }
    MEMBERSHIP {
        ObjectId id
        string role
        string status
    }
    COURSE {
        ObjectId id
        string title
        string status
    }
    LESSON {
        ObjectId id
        string title
        int order
    }
    ENROLLMENT {
        ObjectId id
        string status
    }
    PROGRESSION {
        ObjectId id
        int positionSeconds
        boolean completed
    }
    ORDER {
        ObjectId id
        decimal amountDT
        string status
    }
    PRODUCT {
        ObjectId id
        string title
        decimal priceDT
    }
    PAYMENT {
        ObjectId id
        string provider
        string status
    }
    SUBSCRIPTION {
        ObjectId id
        string status
        date currentPeriodEnd
    }
    WALLET {
        ObjectId id
        decimal balanceDT
    }
    PAYOUT {
        ObjectId id
        decimal amountDT
        string status
    }
    POST {
        ObjectId id
        string title
        string status
    }
```

### 9.11 Architecture en quatre couches (chapitre 3)

```mermaid
flowchart TB
    subgraph L4["Couche 4 — Navigateur"]
        B[React 19 · composants serveur et client · FR/EN/AR-RTL]
    end
    subgraph L3["Couche 3 — Interface Next.js 15"]
        P[Pages 49 · routes API locales 16 · proxy · client HTTP]
    end
    subgraph L2["Couche 2 — API NestJS 11"]
        G[Gardes · pipes · 11 domaines · 127 services · 846 routes]
    end
    subgraph L1["Couche 1 — Données et services"]
        D[(MongoDB 82 schémas · Redis · MinIO · ClamAV · Meilisearch · Stripe)]
    end
    B -->|HTTPS| P
    P -->|REST JSON| G
    G -->|TCP / pilotes| D
```

### 9.12 Matrice des permissions (tableau, pas diagramme)

| Permission | Membre | Staff | Créateur | Admin |
|---|:---:|:---:|:---:|:---:|
| Lire le contenu public | ✓ | ✓ | ✓ | ✓ |
| Publier un post | — | ✓ | ✓ | ✓ |
| Modérer un post | — | ✓ | ✓ | ✓ |
| Inviter un membre | — | ✓ | ✓ | ✓ |
| Créer un cours | — | — | ✓ | ✓ |
| Gérer les paiements | — | — | ✓ | ✓ |
| Gérer la plateforme | — | — | — | ✓ |

---

## 10. Tableaux, figures, équations, code source

### 10.1 Numérotation

- **Par chapitre** : `Figure 3.2`, `Tableau 2.4`, `Équation (3.1)`.
- Ordre d'apparition strict dans le texte.
- Le texte **annonce** l'objet avant : « La figure 3.2 présente… », jamais « voir figure ci-dessous ».
- Chaque figure et chaque tableau doit être cité au moins une fois.

### 10.2 Légendes

| Objet | Position de la légende | Style |
|---|---|---|
| Figure | **Sous** la figure | Centrée, 10–12 pt, « Figure N.M — Titre » |
| Tableau | **Au-dessus** du tableau | « Tableau N.M — Titre » |
| Équation | Numéro à droite | `(N.M)` |
| Code | Au-dessus (titre) | « Listing N.M — Rôle du code » |

### 10.3 Tableaux

- En-têtes en gras, filets horizontaux (`booktabs` : `\toprule`, `\midrule`, `\bottomrule`), pas de
  quadrillage vertical sauf nécessité.
- Pas de tableau coupé sur deux pages ; sinon `longtable` avec en-tête répété.
- Un tableau ne contient pas deux informations redondantes avec une figure.
- Unités dans l'en-tête, pas dans chaque cellule.
- Source en bas à droite si données reprises.

### 10.4 Équations

```latex
\begin{equation}
    T_{p95} = \frac{1}{N}\sum_{i=1}^{N} t_i
    \label{eq:latence}
\end{equation}
```

Avec légende des symboles sous l'équation : `Avec : T_{p95} — latence au 95e centile (ms) ; N — nombre de requêtes.`

### 10.5 Code source

- Extraits de **≤ 20 lignes**, uniquement s'ils portent une décision.
- Police monospace 9–10 pt, interligne simple, fond gris très clair ou cadre fin.
- Numéros de ligne si l'on y fait référence.
- Pas de code mort, pas de `console.log`, pas de secrets.
- Le code complet va en annexe.

```latex
\usepackage{listings}
\lstset{
  basicstyle=\ttfamily\small,
  numbers=left, numberstyle=\tiny,
  frame=single, breaklines=true,
  showstringspaces=false
}
```

### 10.6 Captures d'écran

- Recadrées sur la zone utile, barre d'état du navigateur masquée.
- Données personnelles anonymisées (noms, e-mails, téléphones).
- Résolution ≥ 150 dpi pour l'impression, jamais étirées.
- Une capture = un point précis commenté dans le texte, pas une galerie.

---

## 11. Citations et bibliographie

### 11.1 Deux systèmes acceptés

| Système | Usage | Exemple dans le texte |
|---|---|---|
| **Numérique (IEEE)** | Le plus courant en ingénierie | « … comme le montre [12] » |
| **Auteur-date (APA 7)** | Souvent imposé en gestion/sciences humaines | « … (Sommerville, 2016) » |

**Choisir un seul système et s'y tenir** jusqu'à la dernière référence.

### 11.2 Formats APA 7 (les plus utilisés)

```
Livre
NOM, P. (Année). Titre de l'ouvrage (édition). Éditeur.

Article
NOM, P., & NOM, P. (Année). Titre de l'article. Nom de la revue, volume(numéro), pages.
https://doi.org/xxxx

Site web
ORGANISME. (Année, mois jour). Titre de la page. Consulté le jour mois année, à l'adresse URL

Mémoire / thèse
NOM, P. (Année). Titre du mémoire [mémoire de fin d'études]. Université, Ville.

Loi
Loi n° 2004-63 du 27 juillet 2004, portant sur la protection des données à caractère personnel,
Journal Officiel de la République Tunisienne, n° 61, 2004.
```

### 11.3 Formats IEEE

```
[1] I. Sommerville, Software Engineering, 10th ed. Boston, MA: Pearson, 2016.
[2] A. Smith and B. Jones, "Title of the paper," IEEE Trans. Softw. Eng., vol. 45, no. 3,
    pp. 210–225, Mar. 2019.
[3] NestJS, "Documentation," nestjs.com. [Accessed: 12-Oct-2026].
```

### 11.4 Règles

- Toute affirmation chiffrée non triviale → une référence.
- Pas de Wikipédia, pas de blogs personnels non identifiés (les guides tunisiens l'interdisent explicitement).
- Préférer : documentation officielle, articles à comité de lecture, normes, rapports d'entreprise.
- 25 à 60 références pour un PFE ; 15 à 30 pour un PFA.
- Chaque référence citée dans le texte apparaît dans la liste, et inversement.
- Logiciels et versions : citer la documentation officielle, pas un tutoriel.
- Date de consultation réelle pour les pages web.

---

## 12. Règles de rédaction et pièges fréquents

### 12.1 Style

- Phrases courtes (≤ 25 mots), une idée par paragraphe.
- Voix active, présent de l'indicatif pour ce que fait le système ; passé composé pour ce qui a été fait.
- Pas de « je » omniprésent : alterner « nous » (démarche) et tournures impersonnelles.
- Définir chaque sigle à sa première apparition.
- Chiffres : espace insécable entre nombre et unité (`300 ms`, `99,5 %`).
- Pas d'anglicismes inutiles quand un équivalent français existe.
- Pas de superlatifs (« révolutionnaire », « unique ») sans preuve.

### 12.2 Erreurs qui coûtent des points

| Erreur | Conséquence |
|---|---|
| Introduction qui dévoile les résultats | Le jury perd l'intérêt et note l'incohérence |
| Chapitre sans introduction ni conclusion partielle | Rupture de lecture |
| Figure non référencée dans le texte | Considérée comme décorative |
| « Voir figure ci-dessous » | Non conforme aux guides |
| Tableau coupé sur deux pages | Illisible |
| Bibliographie non homogène | Perte de crédibilité |
| Captures avec données personnelles | Faute grave (RGPD/INPDP) |
| Code non testé présenté comme fonctionnel | Question piège en soutenance |
| Pages liminaires numérotées en arabe | Non conforme |
| Taux de plagiat > seuil (12–20 %) | Rapport refusé |
| Fautes de frappe dans le titre / les remerciements | Très visible |

### 12.3 Cohérence transverse

- Mêmes noms partout : texte, diagrammes, code, annexes.
- Mêmes chiffres partout : un décompte annoncé en introduction doit se retrouver à l'identique au
  chapitre 5.
- Toute promesse de l'introduction est traitée quelque part ; toute limite est assumée en conclusion.

---

## 13. Soutenance

| Élément | Repère |
|---|---|
| Durée exposé | 15–20 min (souvent 20 min + 20–30 min de questions) |
| Nombre de slides | 15–20 (1 idée par slide, 20–30 s chacune) |
| Plan type | Contexte (2) · problème (2) · existant (2) · conception (4) · démo/captures (4) · résultats (3) · limites et perspectives (2) · fin (1) |
| Démo | Préparée, enregistrée en secours (vidéo), jamais dépendante du Wi-Fi |
| Questions fréquentes | « Pourquoi cette technologie ? », « Qu'avez-vous fait personnellement ? », « Quelle est la limite principale ? », « Combien d'utilisateurs ? » |
| Erreur fatale | Lire ses slides, dépasser le temps, ne pas savoir chiffrer son propre travail |

**Conseil.** Chaque chiffre du rapport doit pouvoir être expliqué en soutenance : d'où il vient,
comment il a été mesuré, sur quel environnement.

---

## 14. Check-list finale avant dépôt

### Mise en forme
- [ ] A4, marges conformes au guide de l'école, reliure 0,5 cm
- [ ] Times 12, interligne 1,5, justifié, césure française
- [ ] Pagination romaine puis arabe, page de garde non numérotée
- [ ] En-têtes et pieds de page cohérents
- [ ] Aucun titre orphelin en bas de page
- [ ] Aucune veuve ni orpheline

### Contenu
- [ ] Page de garde complète (école, département, filière, jury, année)
- [ ] Remerciements et dédicace personnalisés
- [ ] Résumés FR / EN / AR + mots-clés
- [ ] Sommaire, listes des figures, tableaux, abréviations à jour
- [ ] Introduction : contexte, problématique, objectifs, annonce du plan
- [ ] Chaque chapitre : intro partielle + conclusion partielle
- [ ] Chaque figure et tableau annoncé et référencé
- [ ] Conclusion : objectifs vs résultats, limites, perspectives
- [ ] Bibliographie homogène, complète, sans Wikipédia
- [ ] Annexes identifiées A, B, C et citées dans le corps

### Qualité
- [ ] Orthographe vérifiée (correcteur + relecture humaine)
- [ ] Cohérence des noms et des chiffres
- [ ] Toutes les sources de figures indiquées
- [ ] Données personnelles anonymisées
- [ ] Taux de plagiat sous le seuil de l'école
- [ ] PDF/A ou PDF standard, polices embarquées
- [ ] Nom du fichier : `PFA_2026_NOM_Prenom.pdf`
- [ ] Nombre d'exemplaires papier requis par l'école

---

## 15. Application au rapport existant `main.tex`

Le rapport `main.tex` (3 657 lignes, 67 pages PDF) est déjà structuré en 5 chapitres et conforme au
socle : A4, marges 2,5/3,0/2,5 cm, NewTX 12 pt, interligne 1,5, noir et blanc strict, TikZ vectoriel.

### 15.1 Correspondance chapitres

| Chapitre `main.tex` | Ligne | Contenu | Diagrammes présents |
|---|---|---|---|
| Contexte, problématique et choix technologiques | 642 | Organisme, existant, problématique, choix tech, Gantt | Gantt, schéma de dispersion |
| Acteurs, besoins et cas d'utilisation | 1027 | Acteurs, besoins, UC, permissions, backlog | UC global, matrice |
| Conception de l'architecture | 1511 | Couches, domaines, rôles, données, API, séquences, déploiement | 8 TikZ |
| Réalisation | 2230 | Domaines, dépôt de fichiers, abonnements, jobs, CI, proxy, permissions, temps réel, durcissement | 4 TikZ |
| Tests, validation et exploitation | 3041 | Stratégie, unitaires, E2E, résultats, sécurité, exploitation, incidents | Tableaux |

### 15.2 Ce qui reste à compléter

| Élément | Emplacement | Action |
|---|---|---|
| Page de garde | `main.tex:247–292` | Remplacer les 12 `\todo{}` (université, école, département, filière, étudiant, encadrants, jury, année) |
| Dédicace / remerciements | `main.tex:309–326` | Remplacer 6 `\todo{}` par des noms et des faits précis |
| Titre du fichier README | `README.md` | Corriger « Zaino AI » → « Chabaqa », 60 → 67 pages |
| 24 `\todo{}` au total | — | `grep -n '\\todo{' main.tex` |
| Vérification des dimensions | — | 67 p. : correct pour un PFE ingénieur, à réduire si l'école impose 35–45 p. |

### 15.3 Points forts à conserver

- Chiffres mesurés sur le dépôt (846 routes, 82 schémas, 11 domaines, 127 services).
- Limites assumées et mesurées (couverture 20,78 % / 12,42 %) : rare et valorisé.
- Diagrammes TikZ vectoriels : conformes à l'exigence d'impression.
- Aucune donnée inventée : règle explicite en tête de fichier.

### 15.4 Recommandations

1. **Remplir les 24 `\todo{}`** avant tout autre travail de fond.
2. **Vérifier le quota de pages** de l'école : si 35–45 p. imposées, déplacer les tableaux de
   backlog et les extraits de code en annexes.
3. **Ajouter les diagrammes Mermaid ci-dessus** en TikZ ou en export PDF si le jury attend des
   diagrammes UML normalisés (cas d'utilisation détaillé, états d'abonnement).
4. **Harmoniser la bibliographie** : vérifier que chaque `\cite{}` existe et que chaque entrée est citée.
5. **Mettre à jour le README** du dossier `rapport-pfa` pour qu'il décrive le fichier réel.

---

## 16. Sources consultées

| Référence | URL |
|---|---|
| ISGIS Sfax — Guide de rédaction du rapport de PFE | `https://isgis.rnu.tn/userfiles/files/FORMULAIRES/Guide de rédaction du rapport PFE.pdf` |
| ISEAHM Mahdia — Tutoriel de rédaction et présentation du PFE 2025-2026 | `https://iseahm.rnu.tn/userfiles/files/GIDE PFE ISEAHM 2025-2026.pdf` |
| ENSAF — Guide de rédaction et modèle LaTeX | `https://github.com/hachemite/rapport-pfe-pfa-latex-maroc` |
| ESSAI / Université de Carthage — Modèle LaTeX de rapport PFE | `https://github.com/inestej/TemplatesLatexESSAI` |
| Modèle LaTeX PFE générique (4 chapitres) | `https://github.com/ahmedmakroum/Rapport-PFE-Template-Latex` |
| Dépôt du projet Chabaqa (structure, domaines, schémas, routes) | `/Users/user/Workspace/pfa/chabaqa` |
| Rapport PFA existant | `/Users/user/Workspace/gateway/rapport-pfa/main.tex` |

> Les deux guides d'instituts (`isgis-guide.pdf`, `iseahm-guide.pdf`) sont archivés localement dans
> `/Users/user/Workspace/pfa/research/` pour vérification des valeurs citées.

---

*Document généré le 2 décembre 2026. Les normes d'école évoluent : vérifier la version en vigueur
auprès du service des stages avant dépôt.*
