# Handoff: Zaino AI desktop app (fork of OpenHands)

Written 24 December 2026, for the next AI (or person) taking this over. You have none of the earlier conversation; everything needed is here or in the files it links.

## 1. Where things stand

The app is a fork of OpenHands Agent Canvas 1.60.0. Plan tasks 1–4 are finished. Task 5 (remove outside services) is part way through, and **the working tree does not compile right now**. Tasks 6–8 have not been started.

| Plan task | State |
|---|---|
| 1. Prove the agent works on the Zaino gateway | Done: passed on all four models |
| 2. Fork and baseline | Done, committed |
| 3. Own identity, data folder, ports | Done, committed |
| 4. Zaino as the only provider | Done, committed |
| 5.1 Remove usage tracking | Done, committed |
| 5.2 Remove OpenHands Cloud | **In progress, uncommitted** |
| 5.3 Remove DigitalOcean | **In progress, uncommitted, mixed with 5.2** |
| 5.4 Remove third-party agents (ACP) | Not started |
| 5.5 Remove update check | Not started |
| 5.6 Clean marketplace catalogue | Not started |
| 5.7 Test for banned hosts in built files | Not started |
| Extra: security fix (section 6) | Not started |
| 6. Rebrand | Not started |
| 7. Plain error messages | Not started |
| 8. Package the macOS app | Not started |

The first thing to do is in section 5.

## 2. What the user asked for

- Goal, in the user's words: "make it all zaino ai", "make it all independant zaino ai app". It was later redirected to be built on OpenHands.
- **"i want you to keep this current app as a backup like dont work on it"**: this is the older Tauri app in `/Users/user/Workspace/.zaino-desktop-staging`. Never modify it.
- The user approved the plan and asked for all of tasks 1–8 to be carried out: "try with this key and lets continue all the steps".
- The last request was for this handoff. Work stopped there.
- Local commits have been made as the plan says. **Nothing was pushed, and pushing, opening a PR, deploying or publishing has not been approved.** Ask first.

### The user's working rules (from `~/.claude/CLAUDE.md`; read it)

- Smallest change that solves the problem; match the codebase's style; delete dead code instead of leaving shims; no TODOs or commented-out code. Comments say why, not what.
- Never claim something passes unless you ran it. Say what is unverified. UI changes must be tried in the running app.
- Write a failing test first, then the fix.
- Stage named files, never `git add -A`. Never use `--no-verify` or force-push.
- Never print, log or commit secrets. Do not send the user's email address or personal details to outside services.
- Answer in the user's language, result first.

## 3. Places

| What | Path |
|---|---|
| The fork (work here) | `/Users/user/Workspace/zaino-agent`, branch `zaino`, only remote is `upstream` (OpenHands) |
| The approved plan | `/Users/user/Workspace/gateway/docs/superpowers/plans/2026-12-24-zaino-app.md` |
| Gateway repo (treated as read-only for this work) | `/Users/user/Workspace/gateway` |
| Brand assets | `/Users/user/Workspace/gateway/brand/` (`01-logo/{favicon,png,svg}`, `02-color/colors.{css,json}`, `04-guidelines`) |
| Helper scripts and current error list | `/Users/user/Workspace/gateway/docs/superpowers/zaino-handoff-tools/` |
| Gateway test results | `/Users/user/Workspace/zaino-agent/docs/spike-gateway.md` |
| Baseline results | `/Users/user/Workspace/zaino-agent/docs/baseline.md` |
| Unmodified OpenHands checkout | `/Users/user/Workspace/OpenHands` |
| Temporary work folder (a reboot may clear it) | `/private/tmp/claude-501/s/262981852250/scratchpad` |

### Fixed values

- Product name `Zaino AI`; app id `it.zaino.agent`; data folder `~/.zaino-agent`.
- Ports: 19000 agent server, 19001 automation, 19080 proxy (open this one), 3001 Vite.
- API `https://api.zaino-ai.com/v1`; portal `https://zaino-ai.com`. Never `zaino.soon.it`.
- Models shown: `fast`, `smart` (default), `frontier`, `fable`, sent as `openai/<name>`. Never show an upstream vendor or model name.
- Keep `LICENSE` and the OpenHands copyright notice (MIT requires it). Internal names and `@openhands/*` packages stay, so upstream fixes still merge.
- Node 24 or later, npm 11.12.1, exact dependency versions.

### Stack

Electron, React 19, React Router 8, Vite 8, TypeScript 7, Vitest 5, Tailwind/HeroUI. It starts the Python Agent Server 1.73.1 and Automation 2.4.0 through `uvx`.

## 4. Commits so far

```
23b6d883d feat: remove usage tracking
f9112176c fix: never send another provider's stored key to Zaino
2373a53b1 feat: make Zaino the only model provider
c28c75eca feat: give the Zaino app its own identity, data folder and ports
8641f54c9 docs: record the starting point of the Zaino fork
1c8c6af54 (tag v1.60.0, upstream)
```

Commit trailer used so far: `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Use whatever is right for you.

## 5. Start here: finish removing Cloud and DigitalOcean

### State of the uncommitted work

- 149 files deleted (staged with `git rm`), 169 modified (unstaged). Compared with the last commit: 318 files, +999 / −34,028 lines.
- `npx tsc --noEmit` reports **562 errors: 93 in app source, the rest in tests**. The full list is in `zaino-handoff-tools/tsc-errors.txt`.
- **Do not run `git checkout .`, `git reset --hard`, `git stash drop` or `git clean`.** This work exists only in the working tree.
- Decision: 5.2 and 5.3 go in **one commit**, because both live in the same server-picker files. This departs from the plan's "one commit per step"; tell the user.

### How it was done

- `BackendKind` is now only `"local"` (`src/api/backend-registry/types.ts`). Remote self-hosted Agent Servers stay.
- `fold.cjs` replaced checks that are now constant (for example `backend.kind === "cloud"` becomes false) and dropped the dead branches in 164 files. `unused.cjs` and `prune.py` then removed unused code and imports.
- For DigitalOcean: `src/api/mars`, the managed-agents screens, the pairing/QR "add device" dialog, the mars hooks, the `scripts/mars-*`, `http-body`, `tunnel-client` and `tunnel-registry` scripts and their tests are deleted. Hand edits are done in `entry.client.tsx`, `sidebar-conversation-list.tsx`, `api-key-entry-screen.tsx`, `check-backend-step.tsx`, `use-backends-health.ts`, `types.ts` and `query-keys.ts`.
- `cloud.json` now also has rules for `getMarsBridge()` = null and `marsSessionId` / `marsConfigId` = undefined. **They have not been run yet.**

### Remaining steps

1. Rerun the fold with the new rules, then clean up:

   ```bash
   cd /Users/user/Workspace/zaino-agent
   T=/Users/user/Workspace/gateway/docs/superpowers/zaino-handoff-tools
   git ls-files src | grep -E '\.tsx?$' | grep -v '\.test\.' | xargs node $T/fold.cjs --write $T/cloud.json
   node $T/unused.cjs
   npx tsc --noEmit
   ```

   If `git ls-files` lists a file you deleted without staging, filter it out. Read the diff afterwards: the tool sometimes leaves a `__OBJ__` placeholder (there is one in `recommended-automations-launcher.tsx`, near line 430) or an empty `if` block.

2. Fix the source files by hand. Main ones:

   | File | What to do |
   |---|---|
   | `src/components/features/backends/backend-form-modal.tsx` | Remove the Cloud login column, the option tabs, the provider slide, the kind selector and `inferKindFromHost`. The add dialog should show only the agent-server panel (local/remote toggle, guidance, manual form). Replace the `app.all-hands.dev` placeholder. |
   | `backends/backend-selector.tsx` | Drop cloud organisations, the "Add device" item and its dialog |
   | `backends/manage-backends-modal.tsx` | Drop the managed-agents view, the organisation label, the mars removal modal, cloud login |
   | `backends/backend-row.tsx` | Drop `isMarsSession`, `orgLabel`, `onLogin` |
   | `conversation-panel/conversation-panel-new-thread-picker.tsx` | Keep only the local menu; drop the `backendKind` prop |
   | `home/home-chat-launcher.tsx` (13 errors) | Remove the GitLab relay code |
   | `src/api/canvas-extensions-service.ts` (9) | Remove `getCloudAppsRequest`, `cloudAppStorage`, every `if (cloud)` branch, the `cloud-backend` reason |
   | `src/api/git-service`, `mcp-service`, `skills-service.ts` | Remove the Cloud calls; check whether anything still uses the leftovers |
   | `agent-server-conversation-service.api.ts` | Remove the cloud deletion scope, `getStartTask`, `updateConversationPublicFlag`, unused `runtime` parameters, `addRuntimeOpenHandsCredentialIfNeeded` |
   | `src/contexts/active-backend-context.tsx`, `src/root.tsx`, `src/routes/conversation.tsx` | Remaining mars uses |
   | `root-layout.tsx`, `components/providers/*` | Remove the licence banner, cloud organisation boundary, super-admin setup guide |
   | Settings sidebar, mobile drawer, mobile hub | Remove the Cloud and integrations links |

   Also: `use-deployment-switch.ts` should return only the experimental feature; remove `agentProfileSupports*` (always true), `useStartTasks`, `change-run-as-modal`, `native-integration-panel`, `backend-synced-settings-badge` if unused, `notifySuperAdminSetupStep` calls, free-models and meta-profiles code, and the cookie sign-in mode if nothing uses it.

3. Remove the "lock to cloud" setting: `getLockedCloudHost`, `VITE_LOCK_TO_CLOUD`, `--lock-to-cloud` in `agent-server-config.ts`, `default-backend.ts`, `storage.ts`, `url-selection.ts`, scripts, `bin`, docker, `.env.sample`, workflows. In `storage.ts`, saved cloud servers should be dropped when read.

4. Remove DigitalOcean outside `src`: `electron/main.mjs` (`createMarsTunnelBridge`), `electron/preload-main.cjs` (`marsBridge`), `scripts/{dev-static,dev-with-automation,ingress,static-server,shared-defaults}.mjs`, `config/defaults.json` (`mars` block), `config/features.json` wording, `docker/Dockerfile`, `docker/entrypoint.sh`, `electron-builder.config.mjs` comments, `.env.sample`, `docs/README.md`, `docs/SELF_HOSTING.md`, `playwright.mock-llm.config.ts`, `vitest.*.ts`. Then remove `qrcode-generator` from `package.json`. `ws` may become a dev dependency only: at the last check the only direct import left was a test, so confirm that against the packaged files. The word `grammars` in `syntax-highlighter.ts` is a false match.

5. Clean tests: delete those for removed features, rewrite those that only mention them. `deadmocks.py` lists mocks of missing modules. Do the same for `tests/e2e`.

6. Look for files and exports nothing uses any more.

7. Run every check in section 9, then commit.

`orgId` still runs through query keys and the active selection. It is always null now. The decision was to leave it, to keep the change smaller.

## 6. Security fix to do next, in its own commit

Creating a new model profile copies every visible value from the current settings, including fields like `extra_headers` and `aws_*`. If those settings belong to another provider, its values could be sent to Zaino. The earlier fix (`f9112176c`) covered the stored key, not these fields.

- Where: `src/components/features/settings/sdk-settings/sdk-section-page.tsx` (`buildInitialSettingsFormValues`), `llm-settings-local-view.tsx` (`handleSave`, create mode), `chat/conversation-configuration-modal.tsx` (`createProfileInitialValues`).
- Fix: in both create flows, when the active `llm.base_url` is not `ZAINO_API_BASE_URL`, pass `initialValueOverrides = profileConfigToFormValues(schema, {})`, through one shared helper in `llm-profile-form.ts`.
- Write the failing test first: create mode, with another provider's settings containing `extra_headers`.

## 7. Rest of task 5

- **5.4 Third-party agents (ACP), about 51 files:** `choose-agent-step`, `setup-acp-secrets-step`, `src/constants/acp-*`, `src/api/acp-service`, the checklist item `configure-subscription-agent`, `docs/ACP_AGENTS.md`. `fold.cjs` can be reused with a new rules file.
- **5.5 Update check:** `src/api/agent-canvas-updates.ts`, used by `agent-canvas-update-card.tsx`, `agent-canvas-version-modal.tsx` and `use-latest-agent-canvas-version.ts`.
- **5.6 Catalogue from `@openhands/extensions`:** keep the bundled content; remove entries needing the services above, including the PostHog and DigitalOcean ones. After 5.1, the only `posthog.com` left in the build came from this catalogue.
- **5.7 Test:** built files contain none of `all-hands.dev`, `app.openhands.dev`, `posthog.com`, `digitalocean.com`, and also `z.openhands.dev` (a PostHog relay, added to the plan's list).
- Clean unused translation keys once, at the end of task 5.

## 8. Tasks 6, 7 and 8

The plan has the steps. Extra facts found along the way:

**Task 6, rebrand**
- Links to `docs.openhands.dev`: `backend-form-modal.tsx`, `sdk-settings/field-help.tsx`, `sidebar-onboarding-checklist.constants.ts` (also a Slack invite), `constants/skills-docs.ts`, `manifests/automation-interface.ts`, `manifests/interface-validation.ts`, `routes/canvas-extensions.tsx`. Point them at `zaino-ai.com/docs`.
- "OpenHands" also appears in `electron/main.mjs` messages, the page title, and the onboarding text ("Welcome to OpenHands", and a sample prompt).
- `src/services/settings.ts` sets the git author to `openhands` / `openhands@all-hands.dev`. Change it.
- `.openhands/` paths in translations describe real SDK behaviour. Do not rename them blindly.
- The Python agent's system prompt says "You are OpenHands agent". Ask "who made you?" on all four models. Try to override it through settings; if that is impossible, write a separate plan for forking the SDK.
- `npm run generate-icons` rebuilds icons from `electron/build-resources/icon.png`.
- There are 16 languages. Values identical to English must be listed in `IDENTICAL_VALUE_ALLOWLIST` in `scripts/check-translation-completeness.cjs`.

**Task 7, errors**
- Create `src/utils/zaino-errors.ts` with `describeZainoError(status: number, body: string): { messageKey: string; portalLink: boolean }`.
- Measured: a wrong key gives `valid:false`, `LLMAuthenticationError`, with text "litellm.AuthenticationError: … OpenAIException - authentication failed". An unreachable server gives `LLMServiceUnavailableError`. Both messages expose vendor names and must be replaced.
- Use it in the conversation error display, onboarding, and profile checks (`llm-settings-local-view.tsx`, `conversation-configuration-modal.tsx`).
- Out-of-credit and rate-limit statuses have not been measured. Check the gateway before writing those tests.

**Task 8, package**
- `npm run build:desktop`. Signing and notarising need the user's Apple Developer account. The clean-account install probably needs the user too.
- First cold start took about 8.5 minutes, and the automation health check gave up after 60 seconds. This matters for "no network on first launch".
- Check the five Review Focus cases in the plan, and record results in `docs/release-checklist.md`.

**Leave for later, each its own plan:** device-code sign-in, auto-update, Windows and Linux, bundling Python, forking the Agent SDK.

## 9. Running and checking

`uv` is not installed system-wide. A copy is in the temporary folder, at `scratchpad/spike/uvenv/bin`. If that folder is gone, install `uv` before starting the app.

Start the app (then open http://localhost:19080):

```bash
cd /Users/user/Workspace/zaino-agent && PATH=/private/tmp/claude-501/s/262981852250/scratchpad/spike/uvenv/bin:$PATH OH_CANVAS_SAFE_STATE_DIR=/private/tmp/claude-501/s/262981852250/scratchpad/live-state npm run dev
```

The same command is saved as `zaino-agent` in `gateway/.claude/launch.json`. The app is stopped at the moment.

Checks before each commit:

```bash
npm run lint
npm run check-translation-completeness
npm test
npm run build
```

- `npm run lint` covers types, query returns, oxlint, eslint and prettier.
- The full test suite takes 8–11 minutes. `snaptest.sh <new-name>` runs it on a copy, so you can keep editing. It, `apply.sh` and `live.py` have the temporary folder's path written in; change it if that folder is gone. Run only one full suite at a time.
- The disk had 7 GB free at the last check; the temporary folder uses 7.2 GB.

**Known failures without our changes:** `docker-runtime-packages` (1 test) and `docker-session-key-policy` (2 tests). `recommended-automations` failed once under heavy load.

**Last full run** (usage-tracking step, before its final fixes): 12,780 tests, 12,757 passed, 11 failed. Three were the known ones. The rest were fixed and the 83 affected files passed, but the full suite was not run again after that.

### Not checked yet

- A real conversation through the app's screens. The four-model test used the Python SDK directly.
- That the tracking consent box is gone in the running app.
- That `~/.openhands` stays untouched after a run.
- That title, summary and sub-agent calls avoid non-streaming tool calls, which fail with 502 (section 10).
- Browser (e2e) tests were type-checked, not run.

## 10. Two bugs found in the Zaino gateway

Neither was fixed; the user has not approved changes to the gateway.

1. Tool results sent as a list of text parts never reach the model (missed 12 of 12; as plain text, received 18 of 18). The app works around it with `force_string_serializer: true`. **Do not remove that setting.**
2. Non-streaming replies that contain only a tool call return 502, on all four models. Streaming works. The message comes from `responseGuard` in `guardrails/server.mjs`; the exact cause is not confirmed.

## 11. The API key

- The test key is in `/Users/user/.zaino-spike-key` (readable only by the user). Read it from there. Never print, log, commit or paste it, and never put it in browser storage. It is deliberately not in this document.
- The `ZAINO_API_KEY` environment variable holds an old key that is rejected.
- When testing is finished, delete the file and tell the user to replace the key, because it was pasted into a chat.

## 12. Clean up at the end

Ask the user before deleting anything you did not create.

- `gateway/.claude/launch.json`: the `zaino-agent` entry was added for this work (the file is git-ignored).
- `~/.openhands` and `~/.zaino-agent`: created today by test runs. Look inside first.
- The temporary folder (7.2 GB), including `snap-base`, `snap-t4` and `snap-t5a`, and about 1.2 GB in `~/.cache/uv`.
- This handoff and `zaino-handoff-tools/` are untracked in the gateway repository.

## 13. Decisions to report to the user

- No separate `zaino-key-step.tsx`; the existing onboarding screens were adapted.
- Tracking calls were removed completely instead of being left as empty functions.
- Tracking is also switched off in the Python services (`DO_NOT_TRACK=1`, `ANONYMIZED_TELEMETRY=false`).
- The `LLMSettings` export was removed.
- `z.openhands.dev` was added to the banned hosts.
- Cloud and DigitalOcean share one commit.
- `orgId` stays, always null.
- The plan calls for a final review of the whole branch. If you wrote the code and review it yourself, say so.
