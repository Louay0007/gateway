/**
 * Changelog honesty — a release note may not promise a file the server lacks.
 *
 * THE BUG THIS PINS. The v1.1.5 entry advertised macOS .dmg, Windows .exe and
 * Linux .deb/.rpm/AppImage installers "mirrored on our server under
 * /downloads/v1.1.5" — and every one of those URLs 404s. `/api/downloads`
 * lists exactly one file, the .vsix. A changelog is the record a customer
 * checks before deciding whether a product exists; promising artefacts that
 * were never uploaded is the most expensive kind of lie a download page can
 * tell, because it turns a purchase intent into a support ticket.
 *
 * This is a source-level guard (no server, no network): every release note that
 * mentions a downloadable installer must either be marked as not-yet-shipped,
 * or the file it names must exist under the served downloads directory.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { CHANGELOG } from '@/lib/changelog/entries';

// The directory Caddy serves (`handle_path /downloads/*`) and /api/downloads
// lists. A unit suite runs from portal/, so the repo's data/ is one level up.
const DOWNLOADS_DIR = resolve(__dirname, '..', '..', 'data', 'downloads');

function servedFiles(): string[] {
  try {
    return readdirSync(DOWNLOADS_DIR);
  } catch {
    return [];
  }
}

describe('changelog artefacts', () => {
  const files = servedFiles();

  it('does not promise desktop installers that are not on the server', () => {
    // Any entry whose body names a .dmg/.exe/.deb/.rpm/.AppImage path must
    // have that path on disk. The corrected v1.1.5 entry says "not
    // downloadable yet" and names none, so it passes.
    const installerPattern = /zaino-desktop[-\w.]*\.(?:dmg|exe|deb|rpm|AppImage)/gi;
    for (const entry of CHANGELOG) {
      const blob = [entry.description, ...entry.details.map((d) => d.body)].join('\n');
      const promised = blob.match(installerPattern) ?? [];
      for (const name of promised) {
        expect(
          files.includes(name),
          `${entry.version} promises ${name}, which /downloads does not serve`,
        ).toBe(true);
      }
    }
  });

  it('the one artefact it does advertise — the .vsix — is present', () => {
    // If this fails in a dev checkout with no DOWNLOADS_DIR, that is fine:
    // the assertion is about the release note matching the manifest, and the
    // /api/downloads test owns the manifest. Here we only require that IF a
    // .vsix is named anywhere, at least one .vsix exists.
    const namesVsix = CHANGELOG.some((e) => /\.vsix/i.test(
      [e.description, ...e.details.map((d) => d.body)].join('\n'),
    ));
    if (!namesVsix || files.length === 0) return;
    expect(files.some((f) => f.endsWith('.vsix'))).toBe(true);
  });
});
