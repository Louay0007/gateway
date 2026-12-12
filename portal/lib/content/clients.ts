/**
 * What the clients are, in one place.
 *
 * THE DRIFT THIS FILE USED TO CAUSE. `CLI` here was a second hand-written copy
 * of the CLI facts — version `3.0.76`, a `CLINE_API_KEY` the shipped binary
 * never reads, and a one-shot pinned to a version two majors behind. `/cli`
 * had already moved its copy into `lib/content/cli.ts` (v4.0.1,
 * `ZAINO_API_KEY`) and fixed the page; `/download` still imported `CLI` from
 * here, so two live pages described one product with two different answers.
 *
 * Now there is ONE definition. `CLI_FACTS` in `lib/content/cli.ts` is the
 * source, and `CLI` below is a derived view of it so the existing call sites
 * (`/download`, the landing product section) cannot diverge from `/cli` again.
 * A version printed in two files is a version that eventually disagrees with
 * itself — this removes the second file.
 */

import { CLI_FACTS } from '@/lib/content/cli';

/** Served by Caddy (`handle_path /downloads/*`) from data/downloads. */
export const EXTENSION_FILE = '/downloads/zaino-1.0.1.vsix';
export const EXTENSION_VERSION = '1.0.1';

/**
 * The official CLI, derived from `CLI_FACTS` — never hand-typed here.
 *
 * The command is `zaino`. A `cline` binary is also installed for the desktop
 * app's sidecar, but it is internal and must never be documented to end users,
 * so no surface below names it, and the CI credential is `ZAINO_API_KEY` — the
 * variable the shipped CLI actually reads (`CLINE_API_KEY` did nothing).
 *
 * Node 22+ is required because the launcher runs on Node; the agent binary
 * embeds Bun, so Bun is NOT a user dependency and the page says so — that is
 * the single most common install question.
 */
export const CLI = {
  version: CLI_FACTS.version,
  package: CLI_FACTS.package,
  binary: CLI_FACTS.binary,
  node: CLI_FACTS.node,
  install: CLI_FACTS.install,
  /** A one-shot that proves the key and the path end to end. */
  smoke: CLI_FACTS.smoke,
  oneOff: CLI_FACTS.oneOff,
  signIn: CLI_FACTS.signIn,
  /** The non-interactive credential — `ZAINO_API_KEY`, read by `-P zaino`. */
  ciEnv: 'ZAINO_API_KEY',
  ciExport: CLI_FACTS.ciExport,
  interactive: CLI_FACTS.binary,
} as const;
