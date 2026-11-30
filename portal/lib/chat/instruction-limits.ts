/**
 * The caps on custom instructions, in a module with no database import.
 *
 * WHY THIS FILE EXISTS. These two numbers were exported from
 * `lib/chat/instructions.ts`, which opens with `import { db } from '@/db'`.
 * A client component that imported them — the settings panel, which shows
 * "120 of 4000 characters" under each field — therefore pulled drizzle and
 * the database client into the browser bundle, and a build that evaluates
 * the module graph at import time fails without DATABASE_URL.
 *
 * Pure constants, imported by both the server module and the panel, so the
 * counter under a textarea cannot drift from the column it describes.
 */

/** "About you" — a paragraph, not a file. */
export const MAX_ABOUT = 4000;

/** "How it should respond" — tone and format, shorter than the first. */
export const MAX_STYLE = 2000;
