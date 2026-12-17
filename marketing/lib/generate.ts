/**
 * The model calls — through the gateway, as a customer, so the bots are
 * metered exactly like any other account.
 *
 * WHY OUR OWN API AND NOT A BACKDOOR. An internal shortcut that skipped the
 * meter would make two problems invisible: what an agent actually costs, and
 * what happens when a loop runs away. Both are the reason to run this on a
 * real `zn-` key. If the quota stops the run, that is the signal working.
 *
 * WIRE FORMAT. The gateway speaks OpenAI's /v1/chat/completions at the
 * origin. `model` is a TIER (fast / smart / frontier), never an upstream
 * model name — the alias is resolved at the edge.
 */
import { ANGLES, type Angle } from "./angles.ts";
import { FACTS_PROMPT } from "./prompt.ts";
import type { Draft } from "./draft.ts";

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  /** Tier alias served by the gateway: fast | smart | frontier. */
  model: string;
  timeoutMs: number;
}

export async function complete(
  cfg: LlmConfig,
  system: string,
  user: string,
): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs);
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.8,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: ctl.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`gateway ${res.status}: ${body.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("gateway returned no message content");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

/** Asks the model for one draft on one angle, optionally correcting a rejection. */
export async function generateDraft(
  cfg: LlmConfig,
  angle: Angle,
  avoid: string[],
  feedback?: string,
): Promise<string> {
  const avoidBlock = avoid.length
    ? `\nDÉJÀ PUBLIÉ (ne t'en approche pas, ni le fond ni la formule) :\n${avoid
        .map((h) => `- ${h}`)
        .join("\n")}`
    : "";

  // A rejection reason is fed back verbatim on the retry. Without this the
  // three attempts are three independent draws from the same distribution, and
  // a model that is reliably one word over the limit fails all three. Naming
  // the rule is what makes attempt 2 a correction instead of a re-roll.
  const fixBlock = feedback
    ? `\nTA TENTATIVE PRÉCÉDENTE A ÉTÉ REFUSÉE : ${feedback}\nCorrige exactement ce point, garde le reste.\n`
    : "";

  return complete(
    cfg,
    SYSTEM,
    `Angle : ${angle.id} (${angle.door}) — ${angle.aim}\n${avoidBlock}${fixBlock}\n\nRends uniquement l'objet JSON.`,
  );
}

const SYSTEM = `Tu écris pour Zaino AI. Tu REMPLIS DES CHAMPS, tu n'écris pas de prose libre.

${FACTS_PROMPT}

INTERDIT :
- nommer un modèle fournisseur (pas de Sonnet, Opus, GPT, Claude…)
- suggérer un partenariat ou une affiliation avec OpenAI/Anthropic
- inventer un chiffre, un pourcentage, une économie
- superlatif non vérifiable (le meilleur, le moins cher, n°1)
- un emoji en début de hook

RENDS EXACTEMENT CET OBJET, RIEN D'AUTRE :
{"angle":"<id reçu>","hook":"≤8 mots","what":"une phrase","how":["…","…","…"],"cta":"une phrase","hashtags":["Tunisie","Dev","IA"]}

Contraintes de style :
- Le hook est une phrase nominale ou une question courte. Pas de "Découvrez".
- Chaque "how" commence par un verbe ou un nom, pas par "Nous".
- "what" explique le produit à quelqu'un qui ne l'a jamais vu, en une phrase.
- hashtags : 3 à 5, sans le dièse, larges et non spammeux.
- Langue : français.`;

/** The judge: newest N headlines, one verdict. */
export async function judge(
  cfg: LlmConfig,
  draft: Draft,
  recentHeadlines: string[],
): Promise<"duplicate" | "similar" | "new"> {
  const out = await complete(
    cfg,
    `Tu es un éditeur. On te donne une nouvelle accroche et l'historique des
accroches déjà publiées. Réponds UN MOT : "duplicate" si c'est la même idée
avec d'autres mots, "similar" si c'est la même idée vue d'une autre porte
(même sujet, angle différent), "new" sinon.`,
    `Historique :\n${recentHeadlines.map((h) => `- ${h}`).join("\n")}\n\nNouvelle : ${draft.hook} — ${draft.what}`,
  );
  const t = out.toLowerCase();
  if (t.includes("duplicate")) return "duplicate";
  if (t.includes("similar")) return "similar";
  return "new";
}

export { ANGLES };
