/**
 * What the clients are, in one place.
 *
 * The download page and the landing page's product section both name the
 * extension file, its version and the CLI's package, version and commands.
 * Those drifted twice already on the pricing numbers — a version printed in
 * two files is a version that will eventually disagree with itself.
 */

/** Served by Caddy (`handle_path /downloads/*`) from data/downloads. */
export const EXTENSION_FILE = '/downloads/zaino-1.0.1.vsix';
export const EXTENSION_VERSION = '1.0.1';

/**
 * The official CLI, read from the shipping binary (`zaino --help` and
 * `zaino <cmd> --help`) rather than from an older README.
 *
 * The command is `zaino`. A `cline` binary is also installed for the desktop
 * app's sidecar, but it is internal and must never be documented to end
 * users — so no surface below names it.
 *
 * Node 22+ is required because the launcher runs on Node; the agent binary
 * embeds Bun, so Bun is NOT a user dependency and the page says so — that is
 * the single most common install question.
 */
export const CLI = {
  version: '3.0.76',
  package: 'zaino-ai',
  binary: 'zaino',
  node: '22',
  install: 'npm install -g zaino-ai',
  /** A one-shot that proves the key and the path end to end. */
  smoke: 'zaino "reply with the single word: ready"',
  oneOff: 'npx zaino-ai@3.0.76 --version',
  signIn: 'zaino auth',
  /** CI path: the env var is CLINE_API_KEY even though the product is Zaino. */
  ciEnv: 'CLINE_API_KEY',
  ciExport: 'export CLINE_API_KEY=zn-...',
  interactive: 'zaino',
} as const;

