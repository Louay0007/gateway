/**
 * Every module `server.mjs` imports must be in the edge image.
 *
 * WHY. `edge/Dockerfile` copies an explicit file list, deliberately — the
 * tests must not ship. But the failure mode of forgetting one is silent in
 * the worst way: the image builds, the deploy goes green, and the container
 * crash-loops on its first start with ERR_MODULE_NOT_FOUND. That happened on
 * 2026-12-08 with `user-messages.mjs`, which took the gateway down for real
 * customers until someone read the logs.
 *
 * A build-time check is the only place this can be caught before production,
 * so it lives here and runs with the rest of the edge suite.
 *
 * `node --test edge/dockerfile.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const dockerfile = readFileSync(join(HERE, 'Dockerfile'), 'utf8');
const server = readFileSync(join(HERE, 'server.mjs'), 'utf8');

/** Local modules `server.mjs` imports (`./name.mjs`), transitively one level. */
function localImports(source) {
  const names = new Set();
  for (const m of source.matchAll(/from\s+'(\.\/[^']+\.mjs)'/g)) {
    names.add(m[1].replace('./', ''));
  }
  return names;
}

test('every local module server.mjs imports is copied into the image', () => {
  const needed = localImports(server);
  // Follow one level deeper: server imports identity, which may import others.
  for (const name of [...needed]) {
    try {
      const nested = readFileSync(join(HERE, name), 'utf8');
      for (const inner of localImports(nested)) needed.add(inner);
    } catch {
      // Missing file is the other assertion's job.
    }
  }

  assert.ok(needed.size > 0, 'server.mjs must import at least one local module');

  for (const name of needed) {
    assert.ok(
      dockerfile.includes(name),
      `edge/Dockerfile does not COPY ${name}, but server.mjs imports it. ` +
        `The image will build, the deploy will go green, and the container ` +
        `will crash-loop with ERR_MODULE_NOT_FOUND.`,
    );
  }
});

test('the modules actually exist on disk', () => {
  for (const name of localImports(server)) {
    assert.doesNotThrow(
      () => readFileSync(join(HERE, name), 'utf8'),
      `${name} is imported by server.mjs but missing from edge/`,
    );
  }
});

test('tests are never copied into the image', () => {
  // Check the COPY lines, not the whole file: the Dockerfile's own comment
  // mentions `*.test.mjs` to explain why the list is explicit, and a naive
  // substring search would match that comment.
  const copyLines = dockerfile
    .split('\n')
    .filter((l) => l.trimStart().startsWith('COPY'))
    .join('\n');
  assert.ok(!copyLines.includes('.test.mjs'), 'a test file is being shipped');
  assert.ok(!/COPY\s+\*\.mjs/.test(copyLines), 'the file list must stay explicit');
});
