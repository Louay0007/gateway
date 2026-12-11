import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The per-key allowlist split (0066) is the single most fragile change in the
 * free-tier work.
 *
 * There is no API proxy: customers spend by presenting their key directly to
 * LiteLLM, so the ONLY thing that can refuse an API call is that key's model
 * list. Chat and API share one team, which now carries the UNION of both
 * lists; each key then gets the list for its KIND. If a future refactor pushed
 * one list to every key again, then the moment a Pro customer spent 500 API
 * prompts the job would empty the chat key too — paid chat would die with the
 * API. That regression has no test in the runtime, so it is asserted here,
 * structurally.
 */
const sync = readFileSync('lib/entitlements/sync.ts', 'utf8');
const enforce = readFileSync('lib/jobs/enforce-prompt-limits.ts', 'utf8');
const wall = readFileSync('lib/entitlements/allowed-models.ts', 'utf8');

describe('per-key allowlist', () => {
  it('the team carries the union of chat and API models', () => {
    expect(sync).toContain('wall.chatModels, ...wall.apiModels');
    expect(enforce).toContain('wall.chatModels, ...wall.apiModels');
  });

  it('each key is pushed the list for its own kind, in sync', () => {
    expect(sync).toContain('modelsForKeyKind(wallForKeys');
    expect(sync).toContain('keyKindForToken(organizationId, k.token)');
  });

  it('each key is pushed the list for its own kind, in enforce', () => {
    expect(enforce).toContain('modelsForKeyKind(wall');
    expect(enforce).toContain('keyKindForToken(org.organization_id, k.token)');
  });

  it('neither job pushes a single narrowed list to every key', () => {
    // The old bug shape: `models: allowed` for everyone. It must not appear.
    expect(sync).not.toMatch(/for \(const k of keys\)[\s\S]{0,200}models: allowedModels/);
    expect(enforce).not.toMatch(/for \(const k of keys\)[\s\S]{0,200}models: allowed,/);
  });

  it('modelsForKeyKind reads apiModels for a non-chat key', () => {
    expect(wall).toContain("kind === 'chat' ? wall.chatModels : wall.apiModels");
  });

  it('an unknown token defaults to api (fail closed on spend)', () => {
    // A stray/untagged key is far likelier to be API traffic; the chat key is
    // always tagged and known.
    expect(wall).toContain("rows[0]?.kind === 'chat' ? 'chat' : 'api'");
  });
});
