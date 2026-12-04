# Structure du rapport PFA — Zaino AI

**Objet :** plan de rédaction du rapport de Projet de Fin d'Année pour ce dépôt.
**Méthode :** synthèse de cinq sources indépendantes (voir §1), confrontée au
contenu réel du dépôt (commits, LOC, schéma SQL, services Compose).

> Ce document est un **plan**, pas le rapport. Chaque affirmation sur le projet
> ci-dessous est vérifiable dans le dépôt ; les chiffres inventés sont
> explicitement marqués `[À MESURER]`. Un jury tunisien sanctionne
> l'approximation plus sévèrement que l'absence.

---

## 1. Sources et convergence

| # | Source | Ce qu'elle apporte | Nature |
|---|---|---|---|
| S1 | Modèle LaTeX **INSAT** (Université de Carthage), *Projet de Fin d'études* | Plan en 3 chapitres (Étude théorique / Conception / Réalisation), page de garde avec bloc JURY, 15 règles de rédaction | Modèle d'école, texte intégral |
| S2 | Modèle **ESPRIT** *Mémoire de projet de fin d'études, Cycle d'Ingénieur* | Ordre des pages liminaires, contenu imposé du résumé, règle « chapitres équilibrés, 20–25 pages », règle des annexes ≤ 1/3, glossaire | Modèle d'école, texte intégral |
| S3 | **PFA-Designer** (`reference/structure.md`) | Synthèse de **9 rapports PFA/PFE réels** (INSAT, ISI El Manar, EPMPT, ISIMed, ISET Charguia, ISTLS, ENSIT, FST Fès) + 5 guides (FSGF, ISEAHM, Sup'Com, ENIT TIC, ENET'Com, ITBS) | Corpus comparatif |
| S4 | Guide de rédaction **ISGIS** (Université de Tunis) + **ESIP** Gafsa + **ISET Kairouan** | Annexe identifiée par lettre majuscule + titre ; caractère obligatoire/facultatif de chaque page liminaire | Guides officiels d'écoles |
| S5 | `tesify.fr` (guide PFE 2026) + guides méthodologie EPISUP / Université de Moncton | Le plan se construit **autour de la décision technique**, jamais autour de la chronologie ; état de l'art *instrumental* | Guides méthodologiques |

**Convergence — les cinq sources disent la même chose sur :**

1. L'**ordre des pages liminaires** (identique à une page près).
2. La **numérotation** : chiffres romains pour les liminaires, arabes à partir
   de l'introduction générale.
3. L'obligation d'une **introduction et d'une conclusion par chapitre**, et d'une
   **transition** vers le chapitre suivant.
4. Les **annexes** : pas de limite de volume, mais ≤ 1/3 du document, et aucune
   annexe non citée dans le corps.
5. Le **résumé** structuré (problématique → méthode → solution → mots-clés).
6. La **conclusion** qui reprend les objectifs de l'introduction, sans résultat nouveau.

**Divergence — à trancher avec ton école :**

| Point | Ce que dit chaque source | À vérifier |
|---|---|---|
| Nombre de chapitres | INSAT 3 · ESPRIT 4 · S3 observe 3 à 6 | Le tien |
| Budget de pages | PFA 35–60 · PFE 55–90 · FSGF plafond 60 · ESPRIT 20–25 p/chapitre | Le tien |
| Marges | FSGF 2,5 cm · aucune règle INSAT/ENIT trouvée publiquement | Règlement des études |
| Bloc JURY sur la couverture | Obligatoire au PFE INSAT, absent des modèles ESPRIT | Ton encadrant |
| Synopsis en anglais | FST exige une synthèse FR de 4 pages si le rapport est en anglais | Ton école |

> ⚠️ Aucune grille PFA officielle ESPRIT et aucune règle de marge INSAT/ENIT
> n'est publiée. **C'est la seule information de ce document que tu ne peux pas
> obtenir par recherche** — demande-la à ton encadrant avant de mettre en page.


---

## 2. Structure page par page

Budget cible pour un **PFA** (≈ 60 pages de corps + annexes). La colonne
« Zaino » indique ce que tu as réellement à y mettre.

| # | Page / partie | Page | Pages | Obligatoire | Contenu Zaino |
|---|---|---|---|---|---|
| 0 | Page de garde | — | 1 | Oui (S4) | République Tunisienne / Ministère / Université / École / nature « Rapport de Projet de Fin d'Année » / *Zaino AI — passerelle LLM multi-format* / Réalisé par / Encadré par / Année universitaire |
| 0b | Page de signature / non-plagiat | — | 1 | Selon école | — |
| 1 | Dédicace | — | 1 | Facultatif (S4) | 3–5 lignes, alignées à droite, italique |
| 2 | Remerciements | — | 1 | Oui (S4) | 150–250 mots, un paragraphe par groupe |
| 3 | Résumé + mots-clés (FR) | — | 1 | Oui (S4) | 150–250 mots, 5 temps |
| 4 | Abstract + keywords (EN) | — | 1 | Oui (S2) | Version fidèle, pas mot à mot |
| 5 | Table des matières | — | 1–2 | Oui (S4) | Profondeur 2 niveaux max |
| 6 | Liste des figures | — | 1 | Oui (S2, S4) | ~18 entrées (§4) |
| 7 | Liste des tableaux | — | 1 | Oui (S2, S4) | ~12 entrées (§5) |
| 8 | Liste des annexes | — | 1 | Oui (S4, FST) | A à F (§3, ch. 5) |
| 9 | Liste des abréviations / glossaire | — | 1 | Selon besoin (S4) | ~35 sigles (§7) |
| **I** | **Introduction générale** | **1** | **1–2** | Oui | 4 paragraphes, écrite **en dernier** |
| **1** | **Contexte, problématique et étude de l'existant** | **3** | **10–12** | Oui | Genèse du projet, benchmark des passerelles |
| **2** | **Analyse et spécification des besoins** | **13** | **10–12** | Oui | Acteurs, besoins, cas d'utilisation, backlog |
| **3** | **Conception de l'architecture** | **23** | **14–16** | Oui | 9 diagrammes — le cœur du rapport |
| **4** | **Réalisation et mise en œuvre** | **37** | **14–16** | Oui | Sprint par module, extraits de code |
| **5** | **Tests, validation et exploitation** | **51** | **8–10** | Oui | 87 fichiers de test, déploiement, incidents |
| — | **Conclusion générale et perspectives** | **60** | **2** | Oui | Bilan honnête + 2–3 perspectives |
| — | Bibliographie / Webographie | — | 1–2 | Oui | Style IEEE numéroté `[n]` |
| A–F | Annexes | A-1… | 10–20 | Oui | ≤ 1/3 du document |

**Règles de ce tableau, toutes sourcées :**

- L'introduction et la conclusion sont **plus courtes** que les chapitres
  (S1 : « à part l'introduction et la conclusion, naturellement plus courts »).
- Les chapitres sont **équilibrés** entre eux (S1, S2).
- Le corps commence **page 1** en chiffres arabes ; les liminaires sont en
  romains (S3, S4).
- Chaque chapitre s'ouvre sur une introduction de 0,3–0,5 page (« Dans ce
  chapitre… ») et se ferme sur une conclusion qui **annonce** le suivant (S3).
- Jamais de titre orphelin en bas de page (S1).
- Pas de `1.2` sans `1.1` ; maximum 3 niveaux de numérotation (S1).

---

## 3. Détail chapitre par chapitre

### Introduction générale (1–2 pages, écrite en dernier)

Quatre paragraphes, dans cet ordre (S3, S5). Elle **ne contient aucun résultat**.

1. **Contexte large** — la demande d'API compatibles OpenAI/Anthropic a explosé ;
   citer **une** source chiffrée `[n]`.
2. **Problème précis** — un client veut changer de fournisseur de modèle sans
   réécrire son intégration ; il lui faut deux formats de fil, un pool partagé et
   un prix en dinars. Aujourd'hui, chaque fournisseur impose son propre format.
3. **Objectif et démarche** — ce que Zaino livre (une clé `zn-`, quatre alias,
   une passerelle auto-hébergée), les contraintes (un seul VPS, ~5–12 $/mois),
   la méthode retenue et la pile en une phrase.
4. **Plan** — au futur, une proposition par chapitre, en terminant par la conclusion.

### Chapitre 1 — Contexte, problématique et étude de l'existant (10–12 p)

| § | Contenu | Source dans le dépôt |
|---|---|---|
| 1.1 | Cadrage du projet, commanditaire, périmètre | `README.md`, `STARTUP-ACT-CONTEXT.md` |
| 1.2 | Étude de l'existant : 8 passerelles comparées | `BLUEPRINT.md` §4.1 — LiteLLM, Bifrost, LLM Gateway, Portkey/Prisma AIRS, Cloudflare AI Gateway, Helicone, Kong, Nginx |
| 1.3 | Critique de l'existant — le tableau critères × solutions | §4.1 (langage, auto-hébergement, gouvernance, débit, licence, verdict) |
| 1.4 | Problématique retenue et décision | §4.1 « Decision: LiteLLM », §4.2 pile de support |
| 1.5 | Méthodologie de conduite | `docs/deploy.md` (déploiement), `Makefile` (43 cibles), historique Git |
| 1.6 | Planification — diagramme de Gantt | `git log` : 2 mois, 353 commits, 191 en octobre / 162 en novembre |

**Ce que le jury attend ici (S3) :** le chapitre doit **se terminer** par un
énoncé de problème clair et un choix de solution justifié — pas un catalogue.
**Piège à éviter :** un état de l'art qui ne débouche sur aucune décision.

> ⚠️ **Honnêteté requise.** Sur `main`, **328 des 353 commits** sont d'un seul
> auteur (`git shortlog -sn HEAD`) ; les autres sont des agents de codage
> (`opencode`, `Devin`, `gateway`). Si le PFA est individuel, dis-le clairement :
> c'est un atout, pas une faiblesse. Ne présente jamais le dépôt comme un travail
> d'équipe — le jury vérifie l'historique. (Les 564 commits visibles avec
> `git shortlog --all` incluent les branches de travail, pas la ligne principale.)

### Chapitre 2 — Analyse et spécification des besoins (10–12 p)

| § | Contenu | Source |
|---|---|---|
| 2.1 | Acteurs et rôles | `IMPLEMENTATION.md` §1 — visiteur, membre d'organisation, 4 paliers staff (`read_only < support < admin < owner`) |
| 2.2 | Besoins fonctionnels | 23 groupes de routes API sous `portal/app/api/` (compte, facturation, chat, clés, admin, appareil…) — 75 gestionnaires au total |
| 2.3 | Besoins non fonctionnels | sécurité (fail-closed, allowlist), latence (`LATENCY.md`), streaming SSE, i18n, a11y |
| 2.4 | Diagramme de cas d'utilisation global | rôles + routes réelles |
| 2.5 | 6–8 cas d'utilisation textuels | pré/post-condition, scénario nominal + alternatif |
| 2.6 | Backlog produit et plan de sprints | migrations 0001→0052 comme journal de bord |

**Traçabilité exigée (S3) :** chaque besoin fonctionnel → un cas d'utilisation →
une ligne de backlog → un test. Le dépôt permet cette chaîne : 38 tables, 75
routes, 87 fichiers de test.


### Chapitre 3 — Conception de l'architecture (14–16 p) — le cœur

| § | Contenu | Source |
|---|---|---|
| 3.1 | Architecture logique en 4 plans | `README.md` : plan de contrôle (portal) / plan de données (Caddy → auth-edge → LiteLLM) |
| 3.2 | Le choix des 4 alias | §Models — `fast`, `smart`, `frontier`, `fable` ; l'alias est le produit |
| 3.3 | Conception de la facturation au pool partagé | `portal/lib/entitlements/quota.ts` (470 lignes) — la formule d'unités pondérées |
| 3.4 | Conception de la substitution `zn-` → `sk-` | `docs/auth-edge.md` — pourquoi LiteLLM l'impose structurellement |
| 3.5 | Le shim `/v1/responses` | `CONTEXT.md` §3 — 716 lignes, 6 règles dures |
| 3.6 | Modèle de données — 38 tables | `portal/db/migrations/*.sql` (52 migrations) |
| 3.7 | Contrat d'API — 75 routes | `portal/app/api/**/route.ts` |
| 3.8 | Maquettes UI et système de design | `portal/components/ui/` (39 primitives), `portal/components/` (16 dossiers) |
| 3.9 | Justification des choix techniques | Next.js 16.4.3, React 19.2, Drizzle, Rust/axum/tantivy, Tailwind 4 |

**Règle (S3) :** les diagrammes de ce chapitre doivent correspondre au code —
noms de classes, endpoints et tables **réels**. Un diagramme générique est la
première chose qu'un rapporteur repère.

### Chapitre 4 — Réalisation et mise en œuvre (14–16 p)

| § | Contenu | Source |
|---|---|---|
| 4.1 | Environnement matériel et logiciel | `docker-compose.yml` : 9 services, 5 volumes |
| 4.2 | Modules réalisés (un § par module) | edge (2 218 l.), portal (187 k l. TS), engine (1 803 l. Rust), jobs (**9 tâches enregistrées**, dont `collect_usage` qui enchaîne l'application du plafond) |
| 4.3 | Le pipeline de déploiement | `docs/deploy.md` — 10 étapes ordonnées |
| 4.4 | Difficultés rencontrées et solutions | `HANDOFF.md` §5.1–5.31, `CONTEXT.md` §11 « Traps » |
| 4.5 | « En chiffres » | 353 commits sur `main` (2 mois), 38 tables, 52 migrations, 75 routes, 41 pages, 87 fichiers de test, 43 cibles Make, 9 services Compose |

**Règle (S3) :** ≤ 15 lignes de code par extrait, et seulement pour illustrer
une **décision de conception**. Le code complet va en annexe ou en lien dépôt.

**Les 5 difficultés les plus racontables (chacune a coûté du temps réel) :**

1. `0038 → 0039` — le pool par alias réintroduisait l'inversion qu'il corrigeait :
   Pro à 50 DT donnait *moins* par modèle que Starter à 25 DT.
2. `prompt_tokens` incluait déjà les lectures de cache → facturation ~2× sur les
   charges à fort cache, coupure anticipée des clients.
3. `max_budget` LiteLLM est un **no-op silencieux** sans Postgres.
4. Une dénylist Caddy échoue **ouverte** : `/health/*`, `/metrics` et
   `/sso/key/generate` étaient publics → passage à une allowlist.
5. `STORE_PROMPTS_IN_SPEND_LOGS` : 773 Mo de conversations clients au repos.

### Chapitre 5 — Tests, validation et exploitation (8–10 p)

| § | Contenu | Source |
|---|---|---|
| 5.1 | Stratégie de test | 87 fichiers, ~1 347 assertions (vitest) + tests Rust + Playwright |
| 5.2 | Tests unitaires et d'intégration | `portal/tests/` — quota, facturation, edge, routes |
| 5.3 | Tests de bout en bout | `portal/e2e/`, suite d'acceptation A-1…A-16 (`scripts/smoke.sh`) |
| 5.4 | Résultats mesurés | `LATENCY.md` §4.1 — décomposition par saut ; **la passerelle = ~5 ms** |
| 5.5 | Sécurité | `portal/tests/security.test.ts`, `route-auth.test.ts`, allowlists |
| 5.6 | Exploitation | `make health`, `make reconcile`, `make backup-drill`, console `/admin` (10 pages) |
| 5.7 | Incidents et bugs corrigés | `HANDOFF.md` §5.18–5.31 |

**Règle (S3) :** des résultats **mesurés**, jamais des affirmations. Les nombres
ci-dessus sont vérifiables ; tout ce qui ne l'est pas doit être lancé ou omis.

### Conclusion générale et perspectives (2 p)

1. **Reprise des objectifs** de l'introduction, un par un, avec l'état honnête :
   atteint / partiellement / non atteint.
2. **Difficultés réelles** (techniques puis organisationnelles) et ce qu'elles ont appris.
3. **Limites précises** — par exemple : pas de test de charge au-delà de N
   utilisateurs ; pas de publication Play Store/App Store ; un seul VPS.
4. **Perspectives** : 2–3 étapes concrètes, classées, réalisables. Aucun résultat nouveau.


---

## 4. Les 14 diagrammes et figures, avec leur contenu exact

Règle commune (S3) : ≤ 12 nœuds par diagramme, sortie vectorielle (TikZ en LaTeX,
ou draw.io/PlantUML exporté en PDF/SVG), légende **sous** la figure, référencée
dans le texte **avant** d'apparaître, source mentionnée si non originale.
Une seule couleur d'accent + ses teintes, réutilisée dans toutes les figures.

| Fig. | Diagramme | Chapitre | Contenu réel à y porter |
|---|---|---|---|
| **1.1** | Gantt de la planification | 1 | 2 mois, jalons par migration. Outil : `pgfgantt` ou GanttProject. ⚠️ À confirmer avec ton encadrant : ne reconstitue pas des sprints qui n'ont pas eu lieu (S3). |
| **2.1** | Cas d'utilisation global | 2 | Acteurs : Client API, Membre d'org, Staff (`read_only`→`owner`), Agent D17. Système : « Passerelle Zaino ». Cas : obtenir une clé, lancer une inférence, consulter l'usage, gérer une organisation, approuver un paiement, administrer un plan. |
| **2.2** | Cas d'utilisation « S'authentifier sur un poste » | 2 | Device flow (`/api/auth/device` → `/verify` → `/token`) : le client sans copier de clé. |
| **2.3** | Cas d'utilisation « Facturer un paiement D17 » | 2 | Dépôt de preuve → file d'attente agent → vérification vision → approbation staff. |
| **3.1** | **Architecture logique** (le diagramme central) | 3 | 4 plans : client / **Caddy** (TLS, allowlist `@modelApi`) / **auth-edge** (réécriture `zn-`→`sk-`, shim `/v1/responses`) / **LiteLLM** (auth, budgets, routage, spend logs) / amont. Plus le plan de contrôle : **portal** (Next.js) et **jobs**. Flèches **annotées du protocole** : HTTPS, HTTP loopback, REST, SQL, Redis. |
| **3.2** | **Déploiement** | 3 | Un VPS, 9 conteneurs Compose, 5 volumes nommés, réseau Docker interne, seuls 22/80/443 ouverts (ufw). LiteLLM publié `127.0.0.1:4000` seulement. Caddy en façade TLS/ACME. |
| **3.3** | **Chaîne de traitement d'une requête** (séquence) | 3 | `client → Caddy → auth-edge → LiteLLM → amont`. Montrer où se fait : substitution de préfixe, sélection de l'alias, décompte des jetons, écriture du `usage_record`. C'est le diagramme qui explique le produit. |
| **3.4** | **Séquence : streaming SSE** | 3 | Ouverture, premiers jetons, trames `data:` non tamponnées (`flush_interval -1`), terminaison propre. Point clé : rien entre LiteLLM et le client ne doit tamponner. |
| **3.5** | **Séquence : le shim `/v1/responses`** | 3 | `codex-cli` → shim (traduction Responses→Chat) → LiteLLM. Pourquoi **devant** LiteLLM et non derrière : la métrologie. |
| **3.6** | **Diagramme de classes / MCD** | 3 | 38 tables réelles, regroupées en 6 paquets : `auth_*` (7), `organizations`/`users`/`organization_members`/`api_keys`/`entitlements`, `plans`/`subscriptions`/`usage_periods`/`usage_records`, `payments_d`/`credit_notes`/`stripe_events`, `chat` (`conversations`/`messages`/`attachments`/`memories`/`projects`/`scheduled_prompts`/`conversation_shares`), `ops` (`job_runs`/`audit_log`/`system_alerts`). **Ne dessine pas les 38 d'un coup** — 6 vues partielles valent mieux qu'une illisible. |
| **3.7** | **Diagramme de composants UI** | 3 | `app/` (41 pages, 6 surfaces : publique, auth, `/chat`, `/dashboard`, `/admin`, handoff) → `components/` (16 dossiers) → `lib/` (25 dossiers). Utile pour justifier l'architecture en couches. |
| **4.1** | **Pipeline de déploiement / CI-CD** | 4 | `git push` → runner auto-hébergé sur la prod → assertion d'IP → refus d'arbre sale → `ff-only` → migrations **avant** le code → rebuild → restart LiteLLM → 5 vérifications post-déploiement. |
| **4.2** | **Machine à états de l'abonnement** | 4 | `trial → active → expiré / suspendu`, renouvellement, grâce Dodo, et l'effet de chaque état sur la liste d'alias autorisés (le « mur »). |
| **5.1** | **Graphique : décomposition de la latence** | 5 | `LATENCY.md` §4.1 — par saut, avec unités. Résultat à retenir : la passerelle contribue ~5 ms sur 2–7 s de génération. |
| **5.2** | **Graphique : répartition des tests / couverture** | 5 | 87 fichiers par domaine. Les nombres doivent être **mesurés** (`npm test`), pas estimés. |

### Figures non-UML qui font gagner des points

- **Capture de la page de garde du produit** et **de la console `/admin`** (ch. 3/4).
- **Capture du chat** en streaming (ch. 4) — prouve que le SSE fonctionne.
- **Extrait du fichier `config/litellm.yaml`** annoté (ch. 3) — montre la
  configuration réelle plutôt que de la décrire.
- **Tableau de benchmark** des 8 passerelles (ch. 1) — c'est un tableau, pas une
  figure, mais c'est la pièce que le jury lit en premier.

### Ce qu'il faut éviter

- Un diagramme UML « générique » téléchargé et renommé : le rapporteur compare
  avec le code, et un nom de classe qui n'existe pas suffit à disqualifier le
  chapitre.
- Un diagramme de cas d'utilisation à 30 ellipses : ≤ 12 nœuds, sinon on scinde.
- Des captures d'écran pleine page non recadrées, non légendées, non référencées.
- Un Gantt dessiné après coup sans rapport avec les dates réelles.


---

## 5. Les 12 tableaux obligatoires

| Tab. | Titre | Ch. |
|---|---|---|
| 1.1 | Comparaison des solutions existantes (8 passerelles × 6 critères) | 1 |
| 1.2 | Exigences non fonctionnelles et cibles | 1 |
| 2.1 | Matrice des acteurs et de leurs permissions | 2 |
| 2.2 | Besoins fonctionnels (ID, libellé, priorité, complexité) | 2 |
| 2.3 | Backlog / plan de sprints | 2 |
| 3.1 | Table des 38 tables de la base (nom, rôle, volume estimé) | 3 |
| 3.2 | Contrat d'API — extrait des 75 routes (méthode, chemin, auth, réponse) | 3 |
| 3.3 | Formule des unités pondérées par alias | 3 |
| 4.1 | Environnement matériel et logiciel (versions exactes) | 4 |
| 4.2 | Les 9 tâches d'arrière-plan (nom, période, rôle) | 4 |
| 5.1 | Plan de test (niveau, outil, nombre, résultat) | 5 |
| 5.2 | Résultats mesurés (latence par saut, p50/p95) | 5 |

Règles (S3, S2) : `booktabs` uniquement, **aucune règle verticale**, légende
**au-dessus** du tableau, ligne d'en-tête en gras, ≤ 6 colonnes, nombres
alignés à droite, unités dans l'en-tête.

---

## 6. La page de garde, champ par champ

Ordre imposé par les modèles INSAT et ESPRIT, du haut vers le bas :

| Zone | Contenu |
|---|---|
| En-tête | République Tunisienne · Ministère de l'Enseignement Supérieur et de la Recherche Scientifique · Université · École |
| Logos | École à gauche, partenaire à droite (facultatif) |
| Nature | **« Rapport de Projet de Fin d'Année »** (et non « de Fin d'Études » — c'est un PFA) |
| Diplôme | « Cycle d'ingénieur en … , spécialité … , Xe année » |
| Titre | **Zaino AI — conception et réalisation d'une passerelle LLM multi-format auto-hébergée** (sous-titre : « Une clé, quatre modèles, un pool partagé ») |
| Réalisé par | Prénom NOM |
| Encadré par | Encadrant académique (+ encadrant professionnel si stage en entreprise) |
| Hôte | Logo et nom de l'entreprise d'accueil, si applicable |
| Bloc JURY | Président · Rapporteur · Examinateur (obligatoire sur le modèle PFE INSAT, absent d'ESPRIT — **vérifie**) |
| Pied | Année universitaire 20xx–20yy |

Une seule couleur d'accent, beaucoup de blanc, pas de fioritures (S1 : « rester
sobre et professionnel », « pas plus de deux couleurs », « pas de caractère
fantaisiste »).

---

## 7. Sigles à définir (liste des abréviations)

`API` · `LLM` · `SSE` · `TLS` · `ACME` · `JWT` · `HMAC` · `REST` · `SDK` ·
`CI/CD` · `ORM` · `SQL` · `MCD` · `UML` · `CRUD` · `RBAC` · `TTFT` · `RPM` ·
`TPM` · `ECTS` · `PFE` · `PFA` · `VPS` · `TTL` · `JSON` · `YAML` ·
`CLI` · `E2E` · `DOM` · `UI` · `UX` · `DT` (= dinar tunisien) · `MTok`

Règle (S1) : tout sigle doit être défini **à sa première utilisation** dans le
texte, en plus de la liste. Un glossaire alphabétique si le volume le justifie.


---

## 8. Règles de rédaction (les 15 règles INSAT, verbatim)

Reprises telles quelles du modèle INSAT — elles sont l'essentiel de ce qu'un
rapporteur sanctionne :

1. Toujours bien numéroter le rapport.
2. Pas plus de **deux couleurs**, pas de caractère fantaisiste.
3. Rester **sobre et professionnel**.
4. Jamais « je » ni « on » — toujours **« nous »**, même en solo.
5. Pas de `1.1` s'il n'y a pas de `1.2`.
6. **Toujours faire relire** par quelqu'un hors du domaine.
7. **Valoriser sa contribution**, la rendre évidente.
8. Une **introduction et une conclusion dans chaque chapitre**.
9. Un **fil conducteur** : le lecteur doit suivre un raisonnement.
10. Définir chaque **abréviation** à sa première apparition ; glossaire si nombreuses.
11. **Ne pas décrire son PC de développement** : seulement le matériel qui
    influence l'application.
12. **Jamais de titre en fin de page**.
13. Privilégier les **termes français** ; un anglicisme plus connu s'écrit en
    italique après sa traduction.
14. **Phrases courtes** : clair et concis.
15. « Un mauvais rapport peut éclipser un excellent travail. »

À quoi s'ajoutent (S2, S3) : chiffres `1 000` et virgule décimale, `12 %` avec
espace insécable, `1^{er}` / `2^{e}`, majuscule au premier mot des titres
seulement, apostrophes `’` et guillemets `« »` — jamais `"`.

---

## 9. Récapitulatif du budget de pages

| Bloc | Pages | Part |
|---|---|---|
| Liminaires (garde → abréviations) | 9–12 | — (romains) |
| Introduction générale | 1–2 | 3 % |
| Ch. 1 Contexte et existant | 10–12 | 18 % |
| Ch. 2 Besoins | 10–12 | 18 % |
| Ch. 3 Conception | 14–16 | 25 % |
| Ch. 4 Réalisation | 14–16 | 25 % |
| Ch. 5 Tests | 8–10 | 13 % |
| Conclusion | 2 | 3 % |
| Bibliographie | 1–2 | — |
| **Corps total** | **60–70** | 100 % |
| Annexes | 10–20 | ≤ 1/3 du total |

Si ton école plafonne à 60 pages (FSGF), compresse les chapitres 1 et 2 en un
seul, et garde le chapitre 3 intact : c'est lui qui porte la note de conception.

---

## 10. Les annexes (A à F, lettre majuscule + titre)

Règle ISGIS/ESIP : identifiées par une **lettre majuscule** et un **titre**,
jamais numérotées, et **toutes citées dans le corps**.

| Annexe | Titre | Contenu |
|---|---|---|
| **A** | Cahier des charges fonctionnel | Version signée, périmètre, hors-périmètre (v1) |
| **B** | Contrat d'API complet | Les 75 routes, méthode/chemin/auth/réponse |
| **C** | Schéma de base de données | DDL des 38 tables, ou le diagramme MCD en pleine page |
| **D** | Configuration de la passerelle | Extrait de `config/litellm.yaml` + `Caddyfile` |
| **E** | Procédures d'exploitation | `make health`, `make reconcile`, `make backup-drill`, restauration |
| **F** | Extrait de code représentatif | Le module de quota ou le shim, ≤ 3 pages, avec renvoi au dépôt |

---

## 11. Bibliographie — format et entrées à prévoir

Style **IEEE numéroté** `[1]`, `[2]`… appelé dans le texte (S3), biblatex.
Sépare au besoin **Bibliographie** (ouvrages, articles) et **Webographie**
(sites, consultés le …). Prévois 6 à 27 entrées (S3 observe cette fourchette
dans les rapports réels) ; la majorité sont des sources web (documentation
LiteLLM, Next.js, Rust, PostgreSQL).

Formes exigées :

- Ouvrage : Auteur, *Titre*, édition, Éditeur, année.
- Site : Auteur ou organisme, « Titre », URL, consulté le jj/mm/aaaa.
- Article : Auteur, « Titre », *Revue*, vol. n, n°, pp. x–y, année.

---

## 12. Checklist de relecture avant dépôt

- [ ] La problématique est claire et **mesurable** ; les objectifs de
      l'introduction sont repris un par un dans la conclusion.
- [ ] L'état de l'art débouche sur une **décision** explicite.
- [ ] La méthodologie est justifiée **et** attestée (dates, jalons).
- [ ] Chaque besoin se retrouve dans un cas d'utilisation, puis un test.
- [ ] Les diagrammes correspondent au **code réel** (noms, endpoints, tables).
- [ ] La contribution personnelle est distinguée du travail réutilisé.
- [ ] Chaque choix technique nomme les **alternatives écartées**.
- [ ] Les tests donnent des résultats **mesurés**, pas des affirmations.
- [ ] Limites et perspectives sont honnêtes et **spécifiques**.
- [ ] Aucun `[À COMPLÉTER]` ni placeholder restant.
- [ ] Chaque figure et chaque tableau est **cité** dans le texte, avec légende
      et source.
- [ ] Chaque citation `[n]` existe dans la bibliographie, et inversement.
- [ ] Aucune formule creuse, aucun paragraphe d'ouverture répété.
- [ ] Typographie française respectée (`« »`, espaces insécables, virgule décimale).
- [ ] Budget de pages respecté ; annexes ≤ 1/3.
- [ ] Contrôle visuel de la page de garde, de la table des matières, de chaque
      ouverture de chapitre, d'une figure, d'un tableau, de la bibliographie :
      aucun débordement, aucun titre orphelin, aucune page blanche.

