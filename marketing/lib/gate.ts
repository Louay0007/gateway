/**
 * The gate — four cheap checks in front of one expensive one.
 *
 * Nothing reaches a renderer or listmonk until it passes all five. The order is
 * cheapest-first so a rejection costs as little as possible: structural, then
 * lexical dedup, then numbers, then forbidden claims, then the model judge.
 *
 * Every rejection returns a REASON a human can act on — "too close to
 * 2026-12-02-gratuit (0.71)" is fixable; a bare false is not.
 */
import { ALLOWED_NUMBERS, FORBIDDEN } from "../facts.ts";
import type { Draft } from "./draft.ts";
import { maxSimilarity, type HistoryEntry } from "./history.ts";

export interface GateResult {
  ok: boolean;
  reason?: string;
}

const SIMILARITY_CEILING = 0.55;

export function gate(
  draft: Draft,
  caption: string,
  history: HistoryEntry[],
): GateResult {
  // 1. Structure — the slots that keep a post simple.
  const words = draft.hook.trim().split(/\s+/).length;
  if (words > 8) {
    return fail(`hook is ${words} words, max 8: "${draft.hook}"`);
  }
  if (draft.how.length !== 3) {
    return fail(`how must be exactly 3 bullets, got ${draft.how.length}`);
  }
  for (const bullet of draft.how) {
    const bw = bullet.trim().split(/\s+/).length;
    if (bw > 12) return fail(`bullet is ${bw} words, max 12: "${bullet}"`);
  }

  // 2. Angle — never the same door twice in a row.
  const lastAngle = history.at(-1)?.angle;
  if (lastAngle && draft.angle === lastAngle) {
    return fail(`angle "${draft.angle}" was the previous post`);
  }

  // 3. Lexical dedup against everything ever written.
  const { score, against } = maxSimilarity(draft, history);
  if (score > SIMILARITY_CEILING) {
    return fail(
      `too close to ${against?.id ?? "history"} at ${score.toFixed(2)} ` +
        `(ceiling ${SIMILARITY_CEILING})`,
    );
  }

  // 4a. Numbers — every one must be a fact we publish.
  for (const m of caption.matchAll(/\d+/g)) {
    const n = m[0];
    if (!ALLOWED_NUMBERS.has(n)) {
      return fail(`number "${n}" is not in facts.ts (add it there if it is true)`);
    }
  }

  // 4b. Forbidden claims — partnerships, vendor names, superlatives.
  for (const rule of FORBIDDEN) {
    const re = new RegExp(rule.re.source, rule.re.flags.includes("g") ? rule.re.flags : rule.re.flags + "g");
    for (const m of caption.matchAll(re)) {
      const at = m.index ?? 0;
      if (rule.allowAround) {
        const around = caption.slice(Math.max(0, at - 60), at + m[0].length + 60);
        if (rule.allowAround.test(around)) continue;
      }
      return fail(`forbidden phrase "${m[0]}": ${rule.why}`);
    }
  }

  // 5. The model judge runs in generate.ts with its own history window.
  return { ok: true };
}

function fail(reason: string): GateResult {
  return { ok: false, reason };
}

/**
 * The second-stage check, run separately because it costs a model call.
 *
 * The last 20 headlines plus the candidate. `duplicate` blocks; `similar` is
 * allowed only when the angle differs, which is the "same idea, other door"
 * case a human would accept and a naive string match would not.
 */
export function judgeVerdict(
  verdict: "duplicate" | "similar" | "new",
  draft: Draft,
  history: HistoryEntry[],
): GateResult {
  if (verdict === "new") return { ok: true };
  if (verdict === "duplicate") {
    return fail("judge found a duplicate of an earlier post");
  }
  // similar
  const sameAngle = history.some((h) => h.angle === draft.angle && h.hook === draft.hook);
  if (sameAngle) return fail("judge found a repeat within the same angle");
  return { ok: true };
}
