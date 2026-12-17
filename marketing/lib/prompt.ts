/**
 * The prompt's fact block — a rendered transcription of facts.ts.
 *
 * Kept separate so the same text can be pasted into a person's review and
 * compared against the numbers the model was given. If a price changes in
 * facts.ts, this string changes with it, and the drift test sees both.
 */
import {
  CHAT_DAILY_FREE,
  PLANS,
  PRIVACY,
  PROMPT_RULES,
  TRIAL_DAYS,
  URL,
  WHAT,
  WIRE_FORMATS,
} from "../facts.ts";

const planLines = PLANS.map(
  (p) =>
    `- ${p.name} : ${p.tnd} DT (réf. ${p.usd} USD) par mois — ${p.prompts} prompts, ` +
    `${p.keys} clés, modèles ${p.models.join(", ")}`,
).join("\n");

export const FACTS_PROMPT = `FAITS ZAINO AI (aucun autre chiffre n'est autorisé)
- Ce que c'est : ${WHAT}.
- Formats d'API compatibles : ${WIRE_FORMATS.join(" et ")} (compatibilité technique, PAS un partenariat).
- Gratuit : ${CHAT_DAILY_FREE} messages de chat par jour, modèles Fast et Smart, sans carte. Pas de clé API sur le gratuit.
- Essai payant : ${TRIAL_DAYS} jours, sans carte.
- Chat : illimité sur tous les plans payants.
${planLines}
- Un prompt, c'est :
${PROMPT_RULES.map((r) => `  • ${r}`).join("\n")}
- Confidentialité :
${PRIVACY.map((r) => `  • ${r}`).join("\n")}
- Site : ${URL}`;
