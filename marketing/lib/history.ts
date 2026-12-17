/**
 * The history file — one JSON object per line, append-only.
 *
 * WHY APPEND-ONLY AND NOT A DATABASE. The only question this file has to
 * answer is "have we said this before", and it has to answer it on a box with
 * no Postgres of its own for marketing. A jsonl of a few hundred lines is
 * readable with `tail`, diffable, and cannot be half-written into an
 * unreadable schema the way a row can. Every write is a single `appendFile`
 * of one complete line, so a crash loses at most the line in flight.
 *
 * WHAT A LINE CARRIES. Enough to re-render the post, enough to block a
 * repeat, and enough to know what actually shipped. `status` is honest:
 * `draft` was created, `scheduled` is queued in listmonk, `published` is only
 * written after listmonk reports the campaign sent.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";

export type Status = "draft" | "scheduled" | "published" | "rejected";

export interface HistoryEntry {
  /** Stable id: YYYY-MM-DD-<angle>-<seq>. */
  id: string;
  /** ISO-8601 UTC, when the row was written. */
  at: string;
  angle: string;
  hook: string;
  headline: string;
  /** The three "how" claims, as published. */
  bullets: string[];
  /** The newsletter as sent: subject and plain-text body. */
  email: { subject: string; text: string };
  hashtags: string[];
  /** ISO when the post is due, or null for a draft. */
  scheduledFor: string | null;
  status: Status;
  /** listmonk campaign id(s), once created. */
  releaseIds: string[];
  /** sha256 of hook+headline, short. Cheap equality check across files. */
  fingerprint: string;
}

export function readHistory(path: string): HistoryEntry[] {
  if (!existsSync(path)) return [];
  const raw = readFileSync(path, "utf8");
  const out: HistoryEntry[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    try {
      out.push(JSON.parse(t) as HistoryEntry);
    } catch {
      // A torn last line from a kill -9 is possible. Skip it rather than
      // refusing to run: the gate only needs the lines it can read.
    }
  }
  return out;
}

export function appendHistory(path: string, entry: HistoryEntry): void {
  appendFileSync(path, JSON.stringify(entry) + "\n", { encoding: "utf8" });
}

/** Angle ids in order, for nextAngles(). */
export function usedAngles(history: HistoryEntry[]): string[] {
  return history.map((h) => h.angle);
}

/**
 * Trigram Jaccard similarity, 0..1.
 *
 * WHY NOT EMBEDDINGS. The gateway has no /v1/embeddings — the retrieval
 * aliases were retired in migration 0071 — so any vector-based dedup would
 * need a second model provider just to answer "is this the same sentence".
 * Trigram overlap answers it for these captions at zero infrastructure, and
 * it fails toward "different", which the LLM judge then catches.
 */
export function similarity(a: string, b: string): number {
  const ta = trigrams(normalise(a));
  const tb = trigrams(normalise(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")   // accents off: "coût" == "cout"
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function trigrams(s: string): Set<string> {
  const padded = `  ${s}  `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
  return out;
}

/** The highest similarity of a candidate against everything in history. */
export function maxSimilarity(
  candidate: { hook: string; how: string[] },
  history: HistoryEntry[],
): { score: number; against: HistoryEntry | null } {
  let best = 0;
  let against: HistoryEntry | null = null;
  // Compare hook + claims, NOT the "what" sentence. The what-line is the
  // canonical product definition and is meant to repeat verbatim across posts;
  // including it made every post after the first look 0.6-similar to it and
  // the gate rejected valid drafts.
  const cand = `${candidate.hook} ${candidate.how.join(" ")}`;
  for (const h of history) {
    const s = similarity(cand, `${h.hook} ${(h.bullets ?? []).join(" ")}`);
    if (s > best) {
      best = s;
      against = h;
    }
  }
  return { score: best, against };
}
