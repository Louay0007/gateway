/**
 * The draft contract — what the model is allowed to return.
 *
 * The model fills SLOTS, it does not write prose. That is the whole defence
 * against "too complex": a hook that does not fit in eight words cannot be
 * silently drifted into a paragraph, because there is no paragraph field. A
 * caption is composed here, from these fields, not streamed from the model.
 */
export interface Draft {
  angle: string;
  /** ≤ 8 words. The line that stops the scroll. */
  hook: string;
  /** One sentence: what Zaino is, in a newcomer's words. */
  what: string;
  /** Exactly three: how it works, each ≤ 12 words. */
  how: string[];
  /** One sentence. Never more. */
  cta: string;
  /** Uppercase, no '#'. The renderer prefixes them. */
  hashtags: string[];
}

/**
 * Parses the model's JSON into a Draft, or throws with the reason.
 *
 * WHY STRICT. A model that returns a plausible object with a missing field is
 * the failure mode that reaches Instagram half-formed. Every field is checked
 * here, before the gate, so a schema error names the field instead of
 * surfacing later as "undefined" in a caption.
 */
export function parseDraft(raw: string): Draft {
  const json = extractJson(raw);
  const o = json as Record<string, unknown>;

  const angle = str(o.angle, "angle");
  const hook = str(o.hook, "hook");
  const what = str(o.what, "what");
  const cta = str(o.cta, "cta");

  if (!Array.isArray(o.how) || o.how.length !== 3 || !o.how.every((x) => typeof x === "string")) {
    throw new Error("draft.how must be exactly 3 strings");
  }
  if (!Array.isArray(o.hashtags) || !o.hashtags.every((x) => typeof x === "string")) {
    throw new Error("draft.hashtags must be an array of strings");
  }

  return {
    angle,
    hook,
    what,
    how: o.how as string[],
    cta,
    hashtags: (o.hashtags as string[]).map((h) => h.replace(/^#/, "").trim()).filter(Boolean),
  };
}

/** Pulls the first {...} block out of a response that may carry prose around it. */
function extractJson(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("no JSON object in model output");
  const slice = raw.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch (e) {
    throw new Error(`model output is not valid JSON: ${(e as Error).message}`);
  }
}

function str(v: unknown, field: string): string {
  if (typeof v !== "string" || v.trim() === "") {
    throw new Error(`draft.${field} must be a non-empty string`);
  }
  return v.trim();
}
