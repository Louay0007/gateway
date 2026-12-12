/**
 * Client facts — one product, one version.
 *
 * THE DRIFT THIS PINS. `/download` imported a second hand-written `CLI` const
 * (`lib/content/clients.ts`) that said v3.0.76 and a `CLINE_API_KEY` the
 * shipped binary never read, while `/cli` read the real facts (v4.0.1,
 * `ZAINO_API_KEY`) from `lib/content/cli.ts`. Two live pages, one product, two
 * version numbers, and the CI variable on the stale page did nothing.
 *
 * `clients.ts` now DERIVES `CLI` from `CLI_FACTS`, so this asserts the
 * derivation holds and the retired values cannot come back.
 */
import { describe, it, expect } from 'vitest';

import { CLI_FACTS } from '@/lib/content/cli';
import { CLI } from '@/lib/content/clients';

describe('the CLI facts have one source', () => {
  it('derives every version/package/command from CLI_FACTS', () => {
    expect(CLI.version).toBe(CLI_FACTS.version);
    expect(CLI.package).toBe(CLI_FACTS.package);
    expect(CLI.binary).toBe(CLI_FACTS.binary);
    expect(CLI.node).toBe(CLI_FACTS.node);
    expect(CLI.install).toBe(CLI_FACTS.install);
    expect(CLI.signIn).toBe(CLI_FACTS.signIn);
    expect(CLI.smoke).toBe(CLI_FACTS.smoke);
    expect(CLI.oneOff).toBe(CLI_FACTS.oneOff);
  });

  it('publishes the version actually on npm', () => {
    expect(CLI.version).toBe('4.0.1');
    expect(CLI.oneOff).toContain('4.0.1');
    expect(CLI.install).toBe('npm install -g zaino-ai');
  });

  it('names the env var the shipped CLI reads, not the retired one', () => {
    expect(CLI.ciEnv).toBe('ZAINO_API_KEY');
    expect(CLI.ciExport).toContain('ZAINO_API_KEY');
    expect(CLI.ciExport).not.toContain('CLINE_API_KEY');
  });

  it('never re-introduces the drifted values', () => {
    const blob = JSON.stringify(CLI);
    expect(blob).not.toContain('3.0.76');
    expect(blob).not.toContain('CLINE_API_KEY');
    // The package that 404s on npm.
    expect(blob).not.toContain('zaino-cli');
  });
});
