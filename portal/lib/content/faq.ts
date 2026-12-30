/**
 * The FAQ questions and answers — the single copy.
 *
 * WHY A PLAIN MODULE AND NOT THE COMPONENT. `components/marketing/faq-section`
 * is a client component (it animates with GSAP). A server page cannot import
 * from it without pulling that client bundle into the server graph, and the
 * page needs the SAME text to build `FAQPage` structured data. Holding the
 * array here — no directives, no imports — lets the client component render it
 * and the server page serialise it into JSON-LD, with no second copy to drift.
 *
 * ANSWER TEXT IS LOAD-BEARING FOR GEO. Answer engines quote `acceptedAnswer`
 * verbatim, so each answer is written to stand alone: it names the product and
 * the fact, not "as above".
 */
import { FAQ_ITEMS_FR } from './faq.fr';

export interface FaqItem {
  question: string;
  answer: string;
}

/** The FAQ for a locale. English is the source; French mirrors it by index. */
export function faqItemsFor(locale: 'en' | 'fr'): FaqItem[] {
  return locale === 'fr' ? FAQ_ITEMS_FR : FAQ_ITEMS;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What is Zaino AI?',
    answer:
      'Zaino AI is an LLM gateway for developers and teams in Tunisia and beyond. You can chat free with the product, or take an API key with a monthly prompt allowance, speaking the OpenAI and Anthropic wire formats natively so your existing tools work unchanged. Pricing is predictable, in dinars with a dollar reference, and every paid plan is arranged over WhatsApp.',
  },
  {
    question: 'Is there a free plan?',
    answer:
      'Yes. Every account can chat 30 messages a day on the Fast and Smart models, with no card. The free tier has no API keys; those are a paid feature. Your 30 messages reset at midnight, Tunis time. Upgrading lifts the daily cap entirely — chat is unlimited on Pro, Max and Enterprise.',
  },
  {
    question: 'How does usage-based billing work?',
    answer:
      'Each paid plan includes a number of API prompts per month, spendable on any model the plan covers: 1,000 on Zaino Pro, 2,000 on Zaino Max. The allowance meters the API only — the messages you send with an API key from Claude Code, VS Code, or the SDKs. Chat is unlimited on a paid plan and never counts against it. One message you send to the API is one prompt — a tool call, a retried request and a replayed conversation all cost nothing extra. Tokens are metered and shown on your dashboard so you can see what the month costs us, but they never limit you. Only successful inference calls count; failures never consume a prompt.',
  },
  {
    question: 'What happens when I run out of prompts?',
    answer:
      'When the month\'s API prompts are spent, the API returns a clear "out of prompts for this period" error until the plan renews or you upgrade — but chat keeps working, because chat is unlimited on a paid plan. On the free tier, when the day\'s 30 messages are spent, chat pauses until midnight Tunis time. Prompts are a single shared allowance, with no per-model and no per-day ceiling to hit first.',
  },
  {
    question: 'Who provides the models behind Zaino?',
    answer:
      'Zaino is an independent gateway built on Anthropic- and OpenAI-compatible wire formats. Compatibility means your existing SDKs and tools work unchanged against us — it does not imply any partnership with, endorsement by, or affiliation with those vendors, and we do not claim one. What we are responsible for is the layer you actually touch: the key, the quota, the meter and the billing.',
  },
  {
    question: 'Which models are available?',
    answer:
      'The free tier reaches Fast and Smart. Zaino Pro adds Frontier. Zaino Max adds Fable — the long-horizon agent model — on the same key. What the plan changes is which models it unlocks and how many API prompts you get; every model you are entitled to is served at full capability, with no throttled variant and no smaller context window.',
  },
  {
    question: 'Can I switch plans or cancel anytime?',
    answer:
      'Yes. You can change plan or cancel at any time from your dashboard, with no lock-in contract and no hidden fee. A plan change takes effect immediately for your limits; the price is settled on your next renewal, so we never issue a surprise mid-month charge. Cancelling at the end of a period leaves your access running until that period ends.',
  },
  {
    question: 'Is my data secure and private?',
    answer:
      'Every request is TLS-encrypted end to end, and we do not log prompt or response bodies: LiteLLM is configured with store_prompts_in_spend_logs off, so the spend ledger records token counts and cost, never content. We do not train on your data. The full policy is at /privacy.',
  },
  {
    question: 'Can I sign in with Google or GitHub instead of a password?',
    answer:
      'Yes, when those providers are enabled on this deployment. Signing in with a provider you already use skips the password entirely, and if the address it returns has been verified by that provider it is matched to your existing account rather than creating a second one. Nothing is linked on an unverified address, and a provider email that differs from your account email never replaces it. You can keep using a password at any time — the two methods work side by side and neither is ever required.',
  },
  {
    question: 'Why was I asked to confirm my email after signing in with a provider?',
    answer:
      'Because not every provider verifies the address it hands us. GitHub, for example, does not verify addresses it does not own. When the address was not verified by the provider, we create the account but require our own confirmation link before it can create keys, start a checkout, use chat, or redeem a trial. That is deliberate: those actions either cost real money or spend real tokens, and we will not spend them on an address nobody has proven they can receive mail at.',
  },
];
