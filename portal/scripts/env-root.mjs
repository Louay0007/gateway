/**
 * Repo-root environment bootstrap for standalone scripts.
 *
 * `scripts/env.mjs` loads portal/.env and portal/.env.local — the files a
 * `next dev` session reads. But the live SMTP credentials in this deployment
 * live in the REPO-ROOT .env, which is the file docker-compose expands
 * `${SMTP_*}` from. A script that only loads the portal files therefore finds
 * EMAIL_TRANSPORT/SMTP_* unset and quietly falls back to the log transport.
 *
 * Import this AFTER env.mjs and BEFORE any module that reads the environment
 * at evaluation time (lib/email picks its transport in a top-level const, so
 * it must be imported after this runs — import order is the whole point).
 * dotenv never overwrites an already-set variable, so portal-local values win
 * and this only fills the gaps.
 */

import { config as loadEnvFile } from 'dotenv';

loadEnvFile({ path: new URL('../../.env', import.meta.url), quiet: true });
