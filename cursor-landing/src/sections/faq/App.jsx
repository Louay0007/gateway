import { useEffect, useRef, useState } from 'react';

const FAQS = [
  {
    q: 'Is there a free plan?',
    a: 'Yes. Every account can chat 30 messages a day on the Fast and Smart models, with no card. There are no API keys on the free tier and no access to the Frontier or Fable models — those are what the paid plans add. Your 30 messages reset at midnight, Tunis time.',
  },
  {
    q: 'Can I chat as much as I want on a paid plan?',
    a: 'Yes. On Pro, Max and Enterprise the chat is unlimited — the number of messages you send is not metered. The fixed prompts-per-month allowance counts API usage only: the calls you make with an API key from Claude Code, VS Code, or the SDKs. So you can never lose chat because you spent your API prompts, and you can never lose the API because you chatted a lot.',
  },
  {
    q: 'What is a prompt?',
    a: 'On the API, one prompt is one message you send to the model — not a request, not a tool call, not a retry. If you type one question in Claude Code and the agent makes twenty tool calls to answer it, that is one prompt. A retried request is also one prompt: we count the message, not the traffic. Chat messages are not counted against this allowance at all.',
  },
  {
    q: 'Do tool calls or retries cost prompts?',
    a: 'No. The counter walks the conversation and counts the messages you wrote, so a tool round trip and a re-sent request both count zero. Your bill follows your work, not our plumbing.',
  },
  {
    q: 'Are failed requests billed?',
    a: 'No. A timeout, a 429 or a refused request never consumes a prompt.',
  },
  {
    q: 'What happens when I run out?',
    a: "Two meters, two answers. When your month's API prompts are spent, the API pauses until the period resets — but chat keeps working, because chat is unlimited on a paid plan. On the free tier, when today's 30 messages are spent, chat pauses until midnight Tunis time. Either way, an upgrade takes effect immediately, and the dashboard shows what is left and when it resets.",
  },
  {
    q: 'Can I buy extra prompts without waiting for the next month?',
    a: 'Yes — pay as you go. Message us on WhatsApp and buy a pack of 100, 250, 500 or 1,000 extra prompts. Packs cost more per prompt than the subscription (6 DT for 100, 13 DT for 250, 24 DT for 500, 44 DT for 1,000), and they last until the end of your current period. The subscription stays the better deal for a full month; a pack is for the month that ran out early.',
  },
  {
    q: 'What is the difference between Zaino Pro and Max?',
    a: 'Pro is 1,000 prompts on Fast, Smart and Frontier for 40 DT. Max is 2,000 prompts and adds Fable, the long-horizon agent model, plus more keys, for 70 DT. Everything else — the wire formats, the meter, the invoice — is identical.',
  },
  {
    q: 'Why does a Frontier prompt cost the same as a Fast one?',
    a: 'Because you bought prompts, not tokens. We absorb the difference between engines: a Frontier message costs us about fifteen times what a Fast one does, so the plans are priced for the heavy end and a Fast-heavy month is comfortable for both of us.',
  },
  {
    q: 'Which plan should I pick?',
    a: 'Frontier with retrieval, at 1,000 prompts: Zaino Pro at 40 DT. Every model including Fable, plus more keys: Zaino Max at 70 DT. Contract, invoice and a named contact: Enterprise, which is quoted rather than listed.',
  },
  {
    q: 'How do I pay from Tunisia?',
    a: 'Write to us on WhatsApp and we will agree the plan and take the payment, then activate it by hand. Prices in dinars are shown alongside the dollar price, and neither is derived from a floating rate.',
  },
  {
    q: 'How do I pay for a plan?',
    a: 'Message us on WhatsApp and we will agree the plan, take the payment and activate it by hand. Enterprise is invoiced on a contract.',
  },
  {
    q: 'Do you offer annual billing or a company invoice?',
    a: 'Monthly is what the product charges today. For a company invoice with your details, or an annual arrangement, write to us — Enterprise exists for exactly that conversation.',
  },
];

const Plus = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export default function App() {
  const [open, setOpen] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            el.classList.add('in-view');
            io.disconnect();
          }
        });
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="faq-section" aria-labelledby="faq-heading">
      <div className="faq-inner">
        <h2 id="faq-heading">Questions about pricing</h2>
        <div className="faq-list" ref={listRef}>
          {FAQS.map((item, i) => {
            const isOpen = open === i;
            return (
              <div key={item.q} className="faq-item" style={{ '--d': `${i * 45}ms` }}>
                <button
                  type="button"
                  className="faq-q"
                  onClick={() => setOpen(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${i}`}
                >
                  <span>{item.q}</span>
                  <span className={`faq-icon${isOpen ? ' open' : ''}`}><Plus /></span>
                </button>
                <div
                  id={`faq-panel-${i}`}
                  className={`faq-panel${isOpen ? ' open' : ''}`}
                >
                  <div className="faq-panel-inner">
                    <p>{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
