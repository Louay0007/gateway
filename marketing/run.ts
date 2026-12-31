#!/usr/bin/env node
/**
 * run — the whole job: two angles, two drafts, gated, rendered, optionally
 * published.
 *
 *   node marketing/run.ts --dry-run          # prints the newsletter drafts, no publish
 *   node marketing/run.ts --render           # also writes the PNGs
 *   node marketing/run.ts --publish --confirm # uploads and schedules
 *
 * WHY --publish NEEDS --confirm. The same reason the outreach scripts do: an
 * irreversible, externally-visible action should not be one typo away in a
 * shell history. A scheduled post that reaches LinkedIn cannot be unsent, only
 * deleted after people saw it.
 *
 * WHAT IT DOES NOT DO. It never asks the model for a caption string. The model
 * fills slots; the newsletter is composed here from facts.ts. So the worst a bad
 * generation can do is a bad hook, never an invented price.
 */
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";

import { nextAngles } from "./lib/angles.ts";
import { parseDraft, type Draft } from "./lib/draft.ts";
import { generateDraft, judge, type LlmConfig } from "./lib/generate.ts";
import { gate, judgeVerdict } from "./lib/gate.ts";

import { renderCard } from "./lib/render.ts";
import { createCampaign, composeEmail, type ListmonkConfig } from "./lib/listmonk.ts";
import {
  appendHistory,
  readHistory,
  usedAngles,
  type HistoryEntry,
} from "./lib/history.ts";

const HERE = dirname(fileURLToPath(import.meta.url));

interface Opts {
  dryRun: boolean;
  render: boolean;
  publish: boolean;
  confirm: boolean;
  offline: boolean;
  count: number;
}

function parseArgs(argv: string[]): Opts {
  const has = (f: string) => argv.includes(f);
  return {
    dryRun: has("--dry-run") || !has("--publish"),
    publish: has("--publish"),
    render: has("--render") || has("--publish"),
    confirm: has("--confirm"),
    offline: has("--offline"),
    count: 2,
  };
}

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing ${name} in the environment`);
  return v;
}

/** Same as env(), but the error says what connecting the channel means. */
function env2(name: string, hint: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `missing ${name} — ${hint}. A channel must be connected before it can be posted to.`,
    );
  }
  return v;
}

/**
 * Offline fixtures for `--offline`. One canned draft per angle, so the whole
 * pipeline — gate, email compose, render — can be exercised on the box before a
 * gateway key or a listmonk config exists. They are real, publishable French
 * drafts for the first angles; not lorem ipsum, because the point is to see
 * what a finished post actually looks like.
 */
const FIXTURES: Record<string, Draft> = {
  "one-key": {
    angle: "one-key",
    hook: "Une clé, tous les modèles",
    what: "Zaino AI, une passerelle : une clé pour plusieurs modèles, facturée en dinars.",
    how: [
      "Une clé remplace trois comptes",
      "Formats OpenAI et Anthropic compatibles",
      "Une seule facture par mois",
    ],
    cta: "30 messages par jour gratuits.",
    hashtags: ["Tunisie", "Dev", "IA"],
  },
  "how-it-works": {
    angle: "how-it-works",
    hook: "La requête, en trois temps",
    what: "Vous envoyez un message, Zaino choisit le modèle et vous rend la réponse — vous ne voyez qu'une clé.",
    how: [
      "Votre clé envoie la requête",
      "Le bon modèle est choisi",
      "Tokens et coût sont mesurés",
    ],
    cta: "Une clé, une facture, en dinars.",
    hashtags: ["Tunisie", "LLM", "Dev"],
  },
  "free-tier": {
    angle: "free-tier",
    hook: "Essayez sans carte",
    what: "30 messages de chat par jour, sur Fast et Smart, sans carte bancaire.",
    how: [
      "Aucune carte demandée",
      "30 messages chaque jour",
      "Remise à zéro à minuit",
    ],
    cta: "Commencez sur zaino-ai.com.",
    hashtags: ["Dev", "IA", "Tunis", "Startup"],
  },
  "pricing-dinars": {
    angle: "pricing-dinars",
    hook: "La facture en dinars, enfin",
    what: "Zaino AI facture en dinars : pas de conversion surprise en fin de mois.",
    how: [
      "Pro à 40 DT par mois",
      "Max à 70 DT par mois",
      "Chat illimité sur les deux",
    ],
    cta: "3 jours d'essai, sans carte.",
    hashtags: ["Tunisie", "Dev", "IA"],
  },
  "prompt-pool": {
    angle: "prompt-pool",
    hook: "Un retry ne coûte rien",
    what: "Ce qui compte comme un prompt : ce que vous envoyez, pas ce que l'outil réessaie.",
    how: [
      "Un message envoyé = un prompt",
      "Un tool call = 0 prompt",
      "Une inférence réussie compte",
    ],
    cta: "1 000 prompts sur Pro, 2 000 sur Max.",
    hashtags: ["Dev", "Agents", "IA"],
  },
  privacy: {
    angle: "privacy",
    hook: "Ce que notre journal ne garde pas",
    what: "Une passerelle voit passer vos requêtes. Voici ce qu'elle n'enregistre pas.",
    how: [
      "Le coût est gardé, pas le contenu",
      "Aucun entraînement sur vos données",
      "TLS de bout en bout",
    ],
    cta: "Une clé, une facture, en dinars.",
    hashtags: ["Sécurité", "Dev", "Données"],
  },
  "team-keys": {
    angle: "team-keys",
    hook: "Toute l'équipe, une facture",
    what: "Plusieurs clés sur un compte, pour que chaque projet ait la sienne.",
    how: [
      "5 clés sur Pro",
      "10 clés sur Max",
      "Une seule facture par mois",
    ],
    cta: "Une clé par projet, un seul compte.",
    hashtags: ["Startup", "Dev", "Team"],
  },
  "agent-long-run": {
    angle: "agent-long-run",
    hook: "Pour les agents qui tournent", 
    what: "Une boucle d'agent n'a pas besoin d'un prompt par appel — seulement d'un par réussite.",
    how: [
      "Max ajoute le modèle longue-horizon",
      "2 000 prompts par mois",
      "Retry et replay sans consommation",
    ],
    cta: "70 DT par mois, en dinars.",
    hashtags: ["Agents", "Dev", "IA"],
  },
};

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));

  const historyPath = process.env.MARKETING_HISTORY
    ? resolve(process.env.MARKETING_HISTORY)
    : join(HERE, "state/history.jsonl");

  const offline = opts.offline;

  const llm: LlmConfig = {
    baseUrl: process.env.MARKETING_LLM_BASE_URL ?? "https://api.zaino-ai.com/v1",
    apiKey: process.env.MARKETING_LLM_KEY ?? "",
    model: process.env.MARKETING_LLM_MODEL ?? "smart",
    timeoutMs: Number(process.env.MARKETING_LLM_TIMEOUT_MS ?? "60000"),
  };
  if (!offline && !llm.apiKey) throw new Error("missing MARKETING_LLM_KEY (or pass --offline)");

  const history = readHistory(historyPath);
  const angles = nextAngles(usedAngles(history), opts.count);

  console.log(`history: ${history.length} posts, next angles: ${angles.map((a) => a.id).join(", ")}`);

  const prepared: {
    draft: Draft;
    image: string;
    label: string;
  }[] = [];

  for (const angle of angles) {
    const avoid = history.slice(-12).map((h) => h.hook);

    let draft: Draft | null = null;
    let gateBody: string | null = null;
    let lastReason = "";
    let feedback: string | undefined;

    // Four attempts per angle, each given the previous rejection. Two extra
    // over the original three because a correction on attempt 2 usually
    // passes; the fourth is for a model that needs a second nudge.
    for (let attempt = 1; attempt <= 4; attempt++) {
      let raw: string;
      try {
        if (offline) {
          const fx = FIXTURES[angle.id];
          if (!fx) throw new Error(`no offline fixture for angle ${angle.id}`);
          draft = fx;
        } else {
          raw = await generateDraft(llm, angle, avoid, feedback);
          draft = parseDraft(raw);
        }
        gateBody = composeEmail(draft).text;
      } catch (e) {
        lastReason = `generation/parse: ${(e as Error).message}`;
        feedback = lastReason;
        console.warn(`  [${angle.id}] attempt ${attempt}: ${lastReason}`);
        continue;
      }

      const g = gate(draft!, gateBody!, history);
      if (!g.ok) {
        lastReason = g.reason ?? "gate";
        feedback = lastReason;
        console.warn(`  [${angle.id}] attempt ${attempt}: ${lastReason}`);
        continue;
      }

      // The expensive check, only for a draft that already passed the cheap
      // ones, and never in offline mode (there is no model to ask).
      if (!offline) {
        const verdict = await judge(llm, draft!, history.slice(-20).map((h) => h.hook));
        const j = judgeVerdict(verdict, draft!, history);
        if (!j.ok) {
          lastReason = j.reason ?? "judge";
          feedback = lastReason;
          console.warn(`  [${angle.id}] attempt ${attempt}: ${lastReason}`);
          continue;
        }
      }

      lastReason = "";
      break;
    }

    // One exhausted angle must not discard the post the other angle already
    // produced. Skip it with a loud reason and publish what passed; aborting
    // the whole run because one of two ideas would not fit is how a weekly
    // job goes silent for a month.
    if (!draft || !gateBody || lastReason) {
      console.warn(
        `\n!! angle ${angle.id} produced no publishable draft after ${4} attempts: ${lastReason}\n` +
          `   skipping it; the other angle(s) still publish.`,
      );
      continue;
    }

    const image = join(HERE, "out", `${dateStamp()}-${angle.id}`, "card.png");

    // What a human reviews: the slots, then each network's exact caption. This
    // is the deliverable in dry-run mode, so it is printed here and not only
    // when something is published.
    console.log(`\n${"═".repeat(60)}`);
    console.log(`ANGLE ${angle.id} — ${angle.label} (${angle.door})`);
    console.log("═".repeat(60));
    console.log(`HOOK   : ${draft.hook}`);
    console.log(`WHAT   : ${draft.what}`);
    draft.how.forEach((h, i) => console.log(`HOW ${i + 1} : ${h}`));
    console.log(`CTA    : ${draft.cta}`);
    console.log(`TAGS   : ${draft.hashtags.join(", ")}`);
    const mail = composeEmail(draft);
    console.log(`\n▸ NEWSLETTER — subject: ${mail.subject}`);
    console.log(mail.text.split("\n").map((l) => (l ? `  │ ${l}` : "  │")).join("\n"));

    prepared.push({ draft, image, label: angle.label });
  }

  if (opts.render) {
    for (const p of prepared) {
      await renderCard({
        draft: p.draft,
        eyebrow: p.label,
        outFile: p.image,
      });
      console.log(`\nimage → ${p.image}`);
    }
  }


  if (!opts.publish) {
    console.log("\n(dry run: nothing uploaded, nothing scheduled)");
    return;
  }

  if (!opts.confirm) {
    throw new Error("--publish requires --confirm (an unsendable action needs two words)");
  }

  // Offline mode with no listmonk config is a legitimate stage: the drafts
  // and the renders are real, only the campaign is skipped.
  const listmonkUrl = process.env.LISTMONK_URL ?? "http://127.0.0.1:9000";
  const lmUser = process.env.LISTMONK_ADMIN_API_USER ?? "api";
  const lmToken = process.env.LISTMONK_API_TOKEN ?? "";
  const listId = Number(process.env.LISTMONK_LIST_ID ?? "0");
  const fromEmail = process.env.MAIL_FROM ?? "";

  if (!lmToken || !listId || !fromEmail) {
    if (offline) {
      console.log("\n(offline, listmonk not configured: rendered locally, nothing queued)");
      return;
    }
    throw new Error("missing LISTMONK_API_TOKEN / LISTMONK_LIST_ID / MAIL_FROM (run configure-listmonk.sh first)");
  }

  const lm: ListmonkConfig = { url: listmonkUrl, user: lmUser, token: lmToken, listId, fromEmail };
  const mode = process.env.MARKETING_POST_TYPE === "draft" ? "draft" : "schedule";

  for (const p of prepared) {
    const mail = composeEmail(p.draft);
    let res: { id: number; status: string };
    const sendAt = mode === "schedule" ? nextSlot() : undefined;
    try {
      res = await createCampaign(lm, { draft: p.draft, mode, sendAt });
    } catch (e) {
      console.error(`\nFAILED to create campaign for ${p.draft.angle}: ${(e as Error).message}`);
      continue;
    }

    const entry: HistoryEntry = {
      id: `${dateStamp()}-${p.draft.angle}`,
      at: new Date().toISOString(),
      angle: p.draft.angle,
      hook: p.draft.hook,
      headline: p.draft.what,
      bullets: p.draft.how,
      email: { subject: mail.subject, text: mail.text },
      hashtags: p.draft.hashtags,
      scheduledFor: sendAt ?? null,
      status: mode === "draft" ? "draft" : "scheduled",
      releaseIds: [String(res.id)],
      fingerprint: "",
    };
    appendHistory(historyPath, entry);
    console.log(`\ncampaign ${res.id} (${res.status}) for ${p.draft.angle}${sendAt ? ` at ${sendAt}` : ""}`);
  }

  console.log(
    "\nCampaign created in listmonk. It is a DRAFT until scheduled/confirmed in the admin UI.\n" +
      "Treat 'scheduled' as accepted-by-listmonk until the campaign shows sent.",
  );
}

/** Today in Tunis (UTC+1, year-round), as YYYY-MM-DD. */
function dateStamp(): string {
  const now = new Date(Date.now() + 3600_000);
  return now.toISOString().slice(0, 10);
}

/**
 * The next posting slot: Tue and Thu, 10:00 and 18:00 Tunis, chosen so two
 * runs never collide and the cadence reads as a person's, not a cron's.
 */
function nextSlot(): string {
  const tunis = new Date(Date.now() + 3600_000);
  const day = tunis.getUTCDay(); // 2 = Tue, 4 = Thu
  const hour = tunis.getUTCHours();
  let addDays = 0;
  if (day === 2 && hour < 10) addDays = 0;
  else if (day === 2 || day === 4) addDays = 2;
  else if (day < 2) addDays = 2 - day;
  else if (day < 4) addDays = 4 - day;
  else addDays = 9 - day; // Fri/Sat/Sun/Mon → next Tuesday
  const at = new Date(tunis);
  at.setUTCDate(at.getUTCDate() + addDays);
  at.setUTCHours(addDays === 0 ? 10 : 18, 0, 0, 0);
  return new Date(at.getTime() - 3600_000).toISOString(); // back to UTC
}

function findInter(): string | null {
  return null;
}

mkdirSync(join(HERE, "state"), { recursive: true });

main().catch((e) => {
  console.error(`\nFAILED: ${(e as Error).message}`);
  process.exit(1);
});
