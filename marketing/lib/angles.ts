/**
 * The angle wheel. Eight fixed ways into the same product.
 *
 * Two posts a run, least-recently-used, never the same angle twice in a row.
 * A fixed small set is the point: it makes "have we said this before"
 * answerable, and it stops the model from inventing a ninth angle that is a
 * restatement of the third with synonyms.
 *
 * `door` is what makes two posts on the same subject different — same fact,
 * entered from another side. The dedup gate compares hooks, so the doorway
 * has to differ before the words do.
 */
export interface Angle {
  id: string;
  /** The register the caption is written in. */
  door: string;
  /** What this angle is FOR, in one line, to keep the model on target. */
  aim: string;
  /** The eyebrow printed on the card. Short, French, no code-speak. */
  label: string;
  /**
   * First-run preference when nothing has been used yet. Lower goes first.
   * Without this a fresh install sorts alphabetically and opens with
   * `agent-long-run`, which is the worst introduction in the set: it assumes
   * the reader already knows what an agent loop is.
   */
  order: number;
}

export const ANGLES: Angle[] = [
  {
    id: "one-key",
    label: "UNE CLÉ",
    order: 1,
    door: "simplification",
    aim: "trois comptes et trois factures deviennent une seule clé",
  },
  {
    id: "pricing-dinars",
    label: "EN DINARS",
    order: 4,
    door: "payment",
    aim: "une facture en dinars, sans carte étrangère ni conversion surprise",
  },
  {
    id: "prompt-pool",
    label: "LE MÉTIER",
    order: 5,
    door: "fairness",
    aim: "ce qui compte comme un prompt, et ce qui ne compte pas",
  },
  {
    id: "privacy",
    label: "CONFIDENTIEL",
    order: 6,
    door: "trust",
    aim: "ce que le journal d'usage ne contient pas",
  },
  {
    id: "agent-long-run",
    label: "AGENTS",
    order: 8,
    door: "agent-builder",
    aim: "une boucle d'agent qui ne consomme que ce qu'elle réussit",
  },
  {
    id: "free-tier",
    label: "GRATUIT",
    order: 3,
    door: "try-before-pay",
    aim: "30 messages par jour sans carte, pour essayer avant de payer",
  },
  {
    id: "team-keys",
    label: "ÉQUIPE",
    order: 7,
    door: "team",
    aim: "plusieurs clés par compte, une seule facture pour l'équipe",
  },
  {
    id: "how-it-works",
    label: "COMMENT",
    order: 2,
    door: "mechanism",
    aim: "comment la passerelle route une requête, en trois temps",
  },
];

/**
 * Picks `n` angles, least-recently-used first, never repeating the last one.
 *
 * `used` is the angle id of every post in history, oldest first. An angle
 * that has never been used sorts before any that has, which is why a fresh
 * install starts on `one-key` (the best introduction) instead of a random one.
 */
export function nextAngles(used: string[], n: number): Angle[] {
  const last = used.at(-1);
  const lastUse = new Map<string, number>();
  used.forEach((id, i) => lastUse.set(id, i));

  const ranked = [...ANGLES]
    // The most recent angle is excluded outright: two posts in a row on the
    // same door reads like a bot with a short memory.
    .filter((a) => a.id !== last)
    .sort((a, b) => {
      const ai = lastUse.has(a.id) ? (lastUse.get(a.id) as number) : -1;
      const bi = lastUse.has(b.id) ? (lastUse.get(b.id) as number) : -1;
      if (ai !== bi) return ai - bi;            // never-used (-1) first
      return a.order - b.order;                 // then the intended intro order
    });

  if (ranked.length < n) {
    throw new Error(`only ${ranked.length} angles available, need ${n}`);
  }
  return ranked.slice(0, n);
}
