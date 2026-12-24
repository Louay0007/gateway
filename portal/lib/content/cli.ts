/**
 * The CLI page's copy and command reference.
 *
 * WHY A MODULE. Every command, flag and path below was read from the shipping
 * binary (`zaino --help`, `zaino <cmd> --help`) and its packaged README, not
 * from an older marketing page. The download page already carried three
 * claims that had drifted from the product — a version three minors behind
 * (3.0.76 against 4.0.1), a package that 404s on npm (`zaino-cli`), and a CI
 * environment variable the CLI does not read (`CLINE_API_KEY` against
 * `ZAINO_API_KEY`) — which is exactly the failure a second hand-written copy
 * produces. Keeping the strings here means the page has one source and the
 * next version bump is one edit.
 *
 * NOTHING HERE IS INVENTED. Where the CLI documents behaviour in prose only
 * (zen's incompatibilities, the non-TTY approval rule) the sentence follows
 * the README's own wording rather than an inference.
 */

/** Install, identity and versions — the facts a reader checks first. */
export const CLI_FACTS = {
  package: 'zaino-ai',
  binary: 'zaino',
  version: '4.0.1',
  install: 'npm install -g zaino-ai',
  /** Pinned so a reader can try it without installing anything globally. */
  oneOff: 'npx zaino-ai@4.0.1 --version',
  /** Minimum Node for the launcher; the agent binary embeds Bun itself. */
  node: '22',
  signIn: 'zaino auth',
  smoke: 'zaino "reply with the single word: ready"',
  /** The non-interactive credential. Read by the shipped CLI (`-P zaino`). */
  ciExport: 'export ZAINO_API_KEY=zn-...',
  configDir: '~/.zaino',
  dataDir: '~/.zaino/data',
  worktreeDir: '~/.zaino/worktrees/',
  dashboardPort: '8787',
} as const;

/**
 * The seven shapes a run takes. Ordered from the one a new user meets first
 * to the ones only CI and long-running work reach for, because that is the
 * order the page should answer them in.
 *
 * `flag` is the token the switcher highlights inside `command` — it is the
 * part of the line that makes this mode this mode. `exits` says whether the
 * run ends by itself, which is the practical difference a reader is scanning
 * for and the one thing the four cards used to bury.
 */
export interface RunMode {
  name: string;
  command: string;
  /** The part of the command that selects this mode. Empty for the default. */
  flag: string;
  /** What you get, in one line. */
  note: string;
  /** The concrete consequence, in the reader's terms. */
  detail: string;
  /** How the run ends. */
  exits: 'When you quit' | 'When the task ends' | 'Immediately';
  /** Whether a tool call can run without a prompt. */
  approval: 'Every call' | 'Default' | 'Read-only';
}

export const RUN_MODES: RunMode[] = [
  {
    name: 'Interactive TUI',
    command: 'zaino',
    flag: '',
    note: 'A full terminal UI, with a plan/act toggle and a prompt per tool.',
    detail:
      'Opens a streaming chat in the current directory: markdown, syntax-highlighted diffs, scrollback and file mentions. `zaino -i "a starting prompt"` opens the same thing with the conversation already begun.',
    exits: 'When you quit',
    approval: 'Every call',
  },
  {
    name: 'One-shot',
    command: 'zaino "audit this package and propose fixes"',
    flag: '',
    note: 'A single turn that exits when the task is done.',
    detail:
      'One-shot runs use yolo mode by default, so a prompt is not left waiting for an answer that will never come in a script. Nothing is asked before a tool runs — this is the mode to point at a repository you can throw away.',
    exits: 'When the task ends',
    approval: 'Default',
  },
  {
    name: 'Act, with approval',
    command: 'zaino --auto-approve false "add a rate limit to the keys route"',
    flag: '--auto-approve false',
    note: 'Keeps a human in front of every tool call.',
    detail:
      'The same agent, with the review put back: each write or command waits for a yes at the terminal. Slower, and the mode to use on a repository you care about.',
    exits: 'When the task ends',
    approval: 'Every call',
  },
  {
    name: 'Plan',
    command: 'zaino -p "plan the Postgres migration"',
    flag: '-p',
    note: 'Read-only reasoning. It writes the plan, not the code.',
    detail:
      'The agent reads the tree and produces the approach; it does not edit files or run commands. Useful when you want to argue with a plan before anyone spends tokens implementing it.',
    exits: 'When the task ends',
    approval: 'Read-only',
  },
  {
    name: 'NDJSON',
    command: 'zaino --json "list every TODO in src/"',
    flag: '--json',
    note: 'One JSON event per line, for `jq` and anything downstream.',
    detail:
      'Styled output is replaced by events, so the run becomes a data source. Needs a prompt argument or piped stdin, and is non-interactive by definition.',
    exits: 'When the task ends',
    approval: 'Default',
  },
  {
    name: 'Worktree',
    command: 'zaino --worktree "try a rewrite of the parser"',
    flag: '--worktree',
    note: 'A detached git worktree, so your working copy is untouched.',
    detail:
      'Creates a real checkout under `~/.zaino/worktrees/` and runs the task there. If the experiment is bad, delete the directory; `main` never moved.',
    exits: 'When the task ends',
    approval: 'Default',
  },
  {
    name: 'Zen',
    command: 'zaino --zen "refactor auth and add tests"',
    flag: '--zen',
    note: 'Fires the task at the hub daemon and exits.',
    detail:
      'There is no human left in the loop once the CLI returns, so every tool is auto-approved. `zaino history` is where you find the session afterwards, or the menubar app notifies you when it finishes. Incompatible with `--data-dir` and `--tui`.',
    exits: 'Immediately',
    approval: 'Every call',
  },
];

/**
 * What people actually use it for, each with the command that does it.
 *
 * A use case without a command is a brochure line, so every entry carries
 * one — and each is a form the CLI documents.
 */
export interface UseCase {
  title: string;
  body: string;
  command: string;
  file: string;
}

export const USE_CASES: UseCase[] = [
  {
    title: 'Review a diff before you open the PR',
    body: 'Pipe any diff into a prompt. The agent reads the changes as a reviewer would and reports what it finds — no checkout, no scratch branch.',
    command: 'git diff origin/main | zaino "review these changes for bugs"',
    file: 'terminal',
  },
  {
    title: 'Fix a failing build in CI',
    body: 'Headless, non-interactive, exits non-zero when the retry limit is reached. `--yolo` skips the prompts that would block a runner with no terminal.',
    command: 'zaino --yolo --retries 5 "run the tests and fix any failures"',
    file: 'ci.sh',
  },
  {
    title: 'Feed results into another tool',
    body: '`--json` streams one event per line, so the run becomes a data source. Here: every text event, newline-separated.',
    command: `zaino --json "list all TODO comments" | jq -r 'select(.type == "agent_event") | .event.text'`,
    file: 'pipeline.sh',
  },
  {
    title: 'Try something reckless, safely',
    body: 'A worktree is a real second checkout. If the experiment is bad, delete the directory; `main` never moved.',
    command: 'zaino --worktree --auto-approve false "rewrite the parser"',
    file: 'terminal',
  },
  {
    title: 'Pick up yesterday\'s session',
    body: 'Every run has an id. `history` lists them, `--id` reopens one with its context intact.',
    command: 'zaino history --limit 10\nzaino --id <session-id>',
    file: 'terminal',
  },
  {
    title: 'Work inside your editor',
    body: 'ACP mode lets an editor drive the CLI over the Agent Client Protocol — the same integration the VS Code extension uses.',
    command: 'zaino --acp',
    file: 'terminal',
  },
];

/** The flags from `zaino --help`, in the order the CLI prints them. */
export interface Flag { flag: string; meaning: string; group: 'Run' | 'Model' | 'State' }

export const FLAGS: Flag[] = [
  { flag: '-p, --plan', meaning: 'Run in plan mode.', group: 'Run' },
  { flag: '-i, --tui', meaning: 'Open the interactive terminal UI.', group: 'Run' },
  { flag: '-y, --yolo', meaning: 'Auto-approve a limited tool set for unsupervised runs. Documented as dangerous outside a sandbox.', group: 'Run' },
  { flag: '--auto-approve <boolean>', meaning: 'Tool auto-approval for all tools. Default true; false runs a prompt in act mode instead of yolo.', group: 'Run' },
  { flag: '--json', meaning: 'Emit NDJSON instead of styled text.', group: 'Run' },
  { flag: '-z, --zen', meaning: 'Dispatch to the background hub daemon and exit. Incompatible with --data-dir and --tui.', group: 'Run' },
  { flag: '--acp', meaning: 'Agent Client Protocol mode, for editor integration.', group: 'Run' },
  { flag: '--retries <count>', meaning: 'Consecutive mistakes before the run halts. Default 3.', group: 'Run' },
  { flag: '-t, --timeout <seconds>', meaning: 'Run timeout. Default 0, which means no timeout.', group: 'Run' },
  { flag: '--thinking <level>', meaning: 'none | low | medium | high | xhigh. Bare --thinking means medium; omitted reuses your last /model choice.', group: 'Model' },
  { flag: '--compaction <mode>', meaning: 'agentic | basic | off. Default agentic; basic truncates locally, off disables compaction.', group: 'Model' },
  { flag: '-m, --model <id>', meaning: 'Model for the session under the selected provider.', group: 'Model' },
  { flag: '-P, --provider <id>', meaning: 'Provider id. Defaults to zaino.', group: 'Model' },
  { flag: '-k, --key <api-key>', meaning: 'Key for this run, also saved as the provider\'s key. Takes precedence over environment variables.', group: 'Model' },
  { flag: '-s, --system <prompt>', meaning: 'Override the default system prompt for this run.', group: 'Model' },
  { flag: '-c, --cwd <path>', meaning: 'Working directory the tools operate in.', group: 'State' },
  { flag: '--id <session-id>', meaning: 'Resume an existing session by id.', group: 'State' },
  { flag: '--config <path>', meaning: 'Configuration directory. Default ~/.zaino.', group: 'State' },
  { flag: '--data-dir <path>', meaning: 'Isolated local state at this path. Also turns on sandbox mode.', group: 'State' },
  { flag: '--hooks-dir <path>', meaning: 'Extra directory of runtime hooks.', group: 'State' },
  { flag: '--worktree', meaning: 'Detached git worktree under ~/.zaino/worktrees/.', group: 'State' },
  { flag: '--kanban', meaning: 'Run the kanban app.', group: 'State' },
  { flag: '--update', meaning: 'Check for updates and install if one exists.', group: 'State' },
  { flag: '-v, --verbose', meaning: 'Verbose runtime diagnostics.', group: 'State' },
];

/** The subcommands, each one from `zaino --help`. */
export interface Command { command: string; meaning: string }

export const COMMANDS: Command[] = [
  { command: 'auth [provider]', meaning: 'Sign in, or seed a provider\'s key and model directly.' },
  { command: 'config', meaning: 'Show the current configuration (`--json` for machines).' },
  { command: 'doctor', meaning: 'Diagnose local trouble. Subcommands: `fix` kills stale processes, `log` opens the runtime log.' },
  { command: 'history', meaning: 'List sessions (`--limit`, default 50). Subcommands: `delete`, `update`, `export <id>`. Export writes a standalone HTML file.' },
  { command: 'mcp', meaning: 'Manage MCP servers: `install <name>` opens the add wizard, `uninstall <name>` removes one.' },
  { command: 'plugin', meaning: 'Manage plugins from a keyword, npm, git, URL or local path.' },
  { command: 'skill', meaning: 'Manage skills through the open `skills` CLI, scoped to Zaino by default.' },
  { command: 'connect [channel]', meaning: 'Bridge a chat surface into sessions. Channels: telegram, slack, gchat, whatsapp, linear.' },
  { command: 'schedule', meaning: 'Create and manage cron or event-driven runs, and export/import them as YAML.' },
  { command: 'hub', meaning: 'Manage the local hub daemon. `hub dashboard` serves a browser dashboard on :8787.' },
  { command: 'update', meaning: 'Check for CLI and kanban updates and install them.' },
  { command: 'version', meaning: 'Print the CLI version.' },
  { command: 'hook', meaning: 'Handle a hook payload from stdin — used by git and editor hooks.' },
  { command: 'kanban', meaning: 'Run the kanban app, installing it first if needed.' },
];

/** What the agent can actually do in a session, from the runtime tool list. */
export const TOOLS = [
  'read_files',
  'search_codebase',
  'editor',
  'run_commands',
  'fetch_web_content',
  'ask_question',
  'skills',
  'spawn_agent',
  'teams',
  'ux_verifier',
] as const;

/** The TUI slash commands that ship with the CLI itself. */
export const SLASH_COMMANDS = ['/model', '/settings', '/config', '/mcp', '/fork', '/team', '/undo'] as const;

/** The chat-surface commands, documented per connector. */
export const CONNECTOR_COMMANDS = [
  '/help',
  '/start',
  '/new',
  '/clear',
  '/whereami',
  '/tools',
  '/yolo',
  '/cwd',
  '/schedule',
  '/abort',
  '/exit',
] as const;

/** Section index for the jump rail under the hero. */
export interface Section { id: string; label: string }

export const SECTIONS: Section[] = [
  { id: 'install', label: 'Install' },
  { id: 'modes', label: 'Run modes' },
  { id: 'use-cases', label: 'Use cases' },
  { id: 'approval', label: 'Approval' },
  { id: 'flags', label: 'Flags' },
  { id: 'commands', label: 'Commands' },
  { id: 'schedules', label: 'Schedules' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'headless', label: 'CI & scripts' },
  { id: 'trouble', label: 'Troubleshooting' },
];

import {
  RUN_MODES_FR,
  USE_CASES_FR,
  FLAGS_FR,
  COMMANDS_FR,
  SECTIONS_FR,
} from './cli.fr';

/** Locale-aware CLI page copy. Commands/flags are shared; prose is translated. */
export function cliContentFor(locale: 'en' | 'fr') {
  if (locale === 'fr') {
    return {
      RUN_MODES: RUN_MODES_FR,
      USE_CASES: USE_CASES_FR,
      FLAGS: FLAGS_FR,
      COMMANDS: COMMANDS_FR,
      SECTIONS: SECTIONS_FR,
    };
  }
  return { RUN_MODES, USE_CASES, FLAGS, COMMANDS, SECTIONS };
}
