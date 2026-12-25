/**
 * French CLI page copy — the same run modes, use cases, flags, commands and
 * section labels as `cli.ts`, translated. Commands and flag names are shared
 * verbatim; only the prose differs.
 */
import type { RunMode, UseCase, Flag, Command, Section } from './cli';

export const RUN_MODES_FR: RunMode[] = [
  {
    name: 'TUI interactive',
    command: 'zaino',
    flag: '',
    note: 'Une interface terminal complète, avec une bascule plan/act et une demande par outil.',
    detail:
      'Ouvre un chat en streaming dans le répertoire courant : markdown, diffs colorés, historique et mentions de fichiers. `zaino -i "un prompt de départ"` ouvre la même chose avec la conversation déjà commencée.',
    exits: 'When you quit',
    approval: 'Every call',
  },
  {
    name: 'One-shot',
    command: 'zaino "audit this package and propose fixes"',
    flag: '',
    note: 'Un seul tour qui se termine quand la tâche est finie.',
    detail:
      'Les runs one-shot utilisent le mode yolo par défaut, pour qu’un prompt n’attende pas une réponse qui ne viendra jamais dans un script. Rien n’est demandé avant qu’un outil s’exécute — c’est le mode à pointer sur un dépôt que vous pouvez jeter.',
    exits: 'When the task ends',
    approval: 'Default',
  },
  {
    name: 'Act, avec approbation',
    command: 'zaino --auto-approve false "add a rate limit to the keys route"',
    flag: '--auto-approve false',
    note: 'Garde un humain devant chaque appel d’outil.',
    detail:
      'Le même agent, avec la revue remise : chaque écriture ou commande attend un oui au terminal. Plus lent, et le mode à utiliser sur un dépôt auquel vous tenez.',
    exits: 'When the task ends',
    approval: 'Every call',
  },
  {
    name: 'Plan',
    command: 'zaino -p "plan the Postgres migration"',
    flag: '-p',
    note: 'Raisonnement en lecture seule. Il écrit le plan, pas le code.',
    detail:
      'L’agent lit l’arborescence et produit l’approche ; il ne modifie pas de fichiers et ne lance pas de commandes. Utile quand vous voulez discuter d’un plan avant que quiconque dépense des jetons pour l’implémenter.',
    exits: 'When the task ends',
    approval: 'Read-only',
  },
  {
    name: 'NDJSON',
    command: 'zaino --json "list every TODO in src/"',
    flag: '--json',
    note: 'Un événement JSON par ligne, pour `jq` et tout ce qui suit.',
    detail:
      'La sortie stylée est remplacée par des événements, le run devient donc une source de données. Nécessite un argument de prompt ou stdin en pipe, et est non interactif par définition.',
    exits: 'When the task ends',
    approval: 'Default',
  },
  {
    name: 'Worktree',
    command: 'zaino --worktree "try a rewrite of the parser"',
    flag: '--worktree',
    note: 'Un worktree git détaché, votre copie de travail reste intacte.',
    detail:
      'Crée un vrai checkout sous `~/.zaino/worktrees/` et y exécute la tâche. Si l’expérience est mauvaise, supprimez le répertoire ; `main` n’a jamais bougé.',
    exits: 'When the task ends',
    approval: 'Default',
  },
  {
    name: 'Zen',
    command: 'zaino --zen "refactor auth and add tests"',
    flag: '--zen',
    note: 'Envoie la tâche au démon hub et se termine.',
    detail:
      'Il ne reste plus d’humain dans la boucle une fois que la CLI rend la main, chaque outil est donc auto-approuvé. `zaino history` est où retrouver la session ensuite, ou l’application menubar vous prévient quand elle se termine. Incompatible avec `--data-dir` et `--tui`.',
    exits: 'Immediately',
    approval: 'Every call',
  },
];

export const USE_CASES_FR: UseCase[] = [
  {
    title: 'Relire un diff avant d’ouvrir la PR',
    body: 'Passez n’importe quel diff dans un prompt. L’agent lit les changements comme le ferait un relecteur et rapporte ce qu’il trouve — sans checkout, sans branche jetable.',
    command: 'git diff origin/main | zaino "review these changes for bugs"',
    file: 'terminal',
  },
  {
    title: 'Réparer un build qui échoue en CI',
    body: 'Sans interface, non interactif, se termine avec un code non nul quand la limite de tentatives est atteinte. `--yolo` saute les invites qui bloqueraient un runner sans terminal.',
    command: 'zaino --yolo --retries 5 "run the tests and fix any failures"',
    file: 'ci.sh',
  },
  {
    title: 'Alimenter un autre outil avec les résultats',
    body: '`--json` diffuse un événement par ligne, le run devient donc une source de données. Ici : chaque événement texte, séparé par des retours à la ligne.',
    command: `zaino --json "list all TODO comments" | jq -r 'select(.type == "agent_event") | .event.text'`,
    file: 'pipeline.sh',
  },
  {
    title: 'Tenter quelque chose de risqué, en sécurité',
    body: 'Un worktree est un vrai second checkout. Si l’expérience est mauvaise, supprimez le répertoire ; `main` n’a jamais bougé.',
    command: 'zaino --worktree --auto-approve false "rewrite the parser"',
    file: 'terminal',
  },
  {
    title: 'Reprendre la session d’hier',
    body: 'Chaque run a un identifiant. `history` les liste, `--id` en rouvre un avec son contexte intact.',
    command: 'zaino history --limit 10\nzaino --id <session-id>',
    file: 'terminal',
  },
  {
    title: 'Travailler dans votre éditeur',
    body: 'Le mode ACP permet à un éditeur de piloter la CLI via l’Agent Client Protocol — la même intégration que l’extension VS Code utilise.',
    command: 'zaino --acp',
    file: 'terminal',
  },
];

export const FLAGS_FR: Flag[] = [
  { flag: '-p, --plan', meaning: 'Exécuter en mode plan.', group: 'Run' },
  { flag: '-i, --tui', meaning: 'Ouvrir l’interface terminal interactive.', group: 'Run' },
  { flag: '-y, --yolo', meaning: 'Auto-approuver un ensemble limité d’outils pour les runs non supervisés. Documenté comme dangereux hors sandbox.', group: 'Run' },
  { flag: '--auto-approve <boolean>', meaning: 'Auto-approbation des outils pour tous les outils. Vrai par défaut ; false affiche une invite en mode act au lieu de yolo.', group: 'Run' },
  { flag: '--json', meaning: 'Émettre du NDJSON au lieu de texte stylé.', group: 'Run' },
  { flag: '-z, --zen', meaning: 'Envoyer au démon hub en arrière-plan et se terminer. Incompatible avec --data-dir et --tui.', group: 'Run' },
  { flag: '--acp', meaning: 'Mode Agent Client Protocol, pour l’intégration éditeur.', group: 'Run' },
  { flag: '--retries <count>', meaning: 'Erreurs consécutives avant l’arrêt du run. 3 par défaut.', group: 'Run' },
  { flag: '-t, --timeout <seconds>', meaning: 'Délai d’expiration du run. 0 par défaut, ce qui signifie aucun délai.', group: 'Run' },
  { flag: '--thinking <level>', meaning: 'none | low | medium | high | xhigh. --thinking seul signifie medium ; omis, réutilise votre dernier choix /model.', group: 'Model' },
  { flag: '--compaction <mode>', meaning: 'agentic | basic | off. agentic par défaut ; basic tronque localement, off désactive la compaction.', group: 'Model' },
  { flag: '-m, --model <id>', meaning: 'Modèle pour la session sous le fournisseur sélectionné.', group: 'Model' },
  { flag: '-P, --provider <id>', meaning: 'Identifiant du fournisseur. zaino par défaut.', group: 'Model' },
  { flag: '-k, --key <api-key>', meaning: 'Clé pour ce run, aussi enregistrée comme clé du fournisseur. Prioritaire sur les variables d’environnement.', group: 'Model' },
  { flag: '-s, --system <prompt>', meaning: 'Remplacer le prompt système par défaut pour ce run.', group: 'Model' },
  { flag: '-c, --cwd <path>', meaning: 'Répertoire de travail dans lequel les outils opèrent.', group: 'State' },
  { flag: '--id <session-id>', meaning: 'Reprendre une session existante par identifiant.', group: 'State' },
  { flag: '--config <path>', meaning: 'Répertoire de configuration. ~/.zaino par défaut.', group: 'State' },
  { flag: '--data-dir <path>', meaning: 'État local isolé à ce chemin. Active aussi le mode sandbox.', group: 'State' },
  { flag: '--hooks-dir <path>', meaning: 'Répertoire supplémentaire de hooks d’exécution.', group: 'State' },
  { flag: '--worktree', meaning: 'Worktree git détaché sous ~/.zaino/worktrees/.', group: 'State' },
  { flag: '--kanban', meaning: 'Lancer l’application kanban.', group: 'State' },
  { flag: '--update', meaning: 'Vérifier les mises à jour et installer s’il y en a une.', group: 'State' },
  { flag: '-v, --verbose', meaning: 'Diagnostics d’exécution détaillés.', group: 'State' },
];

export const COMMANDS_FR: Command[] = [
  { command: 'auth [provider]', meaning: 'Se connecter, ou enregistrer directement la clé et le modèle d’un fournisseur.' },
  { command: 'config', meaning: 'Afficher la configuration actuelle (`--json` pour les machines).' },
  { command: 'doctor', meaning: 'Diagnostiquer les problèmes locaux. Sous-commandes : `fix` tue les processus obsolètes, `log` ouvre le journal d’exécution.' },
  { command: 'history', meaning: 'Lister les sessions (`--limit`, 50 par défaut). Sous-commandes : `delete`, `update`, `export <id>`. Export écrit un fichier HTML autonome.' },
  { command: 'mcp', meaning: 'Gérer les serveurs MCP : `install <name>` ouvre l’assistant d’ajout, `uninstall <name>` en retire un.' },
  { command: 'plugin', meaning: 'Gérer les plugins depuis un mot-clé, npm, git, une URL ou un chemin local.' },
  { command: 'skill', meaning: 'Gérer les skills via la CLI ouverte `skills`, limitée à Zaino par défaut.' },
  { command: 'connect [channel]', meaning: 'Relier une surface de chat aux sessions. Canaux : telegram, slack, gchat, whatsapp, linear.' },
  { command: 'schedule', meaning: 'Créer et gérer des runs cron ou déclenchés par événement, et les exporter/importer en YAML.' },
  { command: 'hub', meaning: 'Gérer le démon hub local. `hub dashboard` sert un tableau de bord navigateur sur :8787.' },
  { command: 'update', meaning: 'Vérifier les mises à jour de la CLI et du kanban et les installer.' },
  { command: 'version', meaning: 'Afficher la version de la CLI.' },
  { command: 'hook', meaning: 'Traiter une charge utile de hook depuis stdin — utilisé par les hooks git et éditeur.' },
  { command: 'kanban', meaning: 'Lancer l’application kanban, en l’installant d’abord si nécessaire.' },
];

export const SECTIONS_FR: Section[] = [
  { id: 'install', label: 'Installer' },
  { id: 'modes', label: 'Modes d’exécution' },
  { id: 'use-cases', label: 'Cas d’usage' },
  { id: 'approval', label: 'Approbation' },
  { id: 'flags', label: 'Options' },
  { id: 'commands', label: 'Commandes' },
  { id: 'schedules', label: 'Planifications' },
  { id: 'connectors', label: 'Connecteurs' },
  { id: 'headless', label: 'CI et scripts' },
  { id: 'trouble', label: 'Dépannage' },
];
