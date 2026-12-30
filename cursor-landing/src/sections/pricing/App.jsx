const WA = '21656794578';
const waPlan = (name) =>
  `https://wa.me/${WA}?text=${encodeURIComponent(`Hello Zaino, I would like to buy ${name}.`)}`;

// December 2026 — 20% off every plan, new checkouts only (portal lib/billing/promo.ts).
const PROMO = { percentOff: 20, startsAt: '2026-12-01T00:00:00+01:00', endsAt: '2027-01-01T00:00:00+01:00' };
const promoActive = () => {
  const now = Date.now();
  return now >= Date.parse(PROMO.startsAt) && now < Date.parse(PROMO.endsAt);
};
const promoPrice = (millimes) => Math.round((millimes * (100 - PROMO.percentOff)) / 100);
const tnd = (millimes) => `${Math.round(millimes / 1000)} DT`;
const usd = (cents) => {
  const d = cents / 100;
  return d % 1 === 0 ? `$${d}` : `$${d.toFixed(2)}`;
};

const PLANS = [
  {
    id: 'free', name: 'Free', free: true,
    description: 'To try the chat before you pay',
    priceCents: 0, priceTnd: 0, prompts: 30,
    features: [
      '30 messages a day',
      'Fast and Smart',
      'No card',
      'Resets at midnight, Tunis time',
    ],
  },
  {
    id: 'pro', name: 'Zaino Pro', popular: true,
    description: 'Frontier reasoning with retrieval built in',
    priceCents: 1600, priceTnd: 40000, prompts: 1000,
    features: [
      '1,000 prompts/month',
      'Unlimited chat',
      'One message you send = one prompt',
      'Fast, Smart and Frontier',
      'Embeddings and rerank',
      '5 API keys',
      'Priority support',
    ],
  },
  {
    id: 'max', name: 'Zaino Max',
    description: 'Every model, including Fable, for long agent runs',
    priceCents: 2900, priceTnd: 70000, prompts: 2000,
    features: [
      '2,000 prompts/month',
      'Unlimited chat',
      'One message you send = one prompt',
      'Fast, Smart, Frontier and Fable',
      'Embeddings and rerank',
      '10 API keys',
      'Priority support',
    ],
  },
  {
    id: 'enterprise', name: 'Enterprise',
    description: 'Contract, invoice and a named contact',
    priceCents: 0, priceTnd: 0, prompts: null,
    features: [
      'Custom prompt volume',
      'Unlimited chat',
      'All four models, embeddings and rerank',
      '100 API keys',
      'SSO and audit API',
      'Priority support',
    ],
  },
];

const Check = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

export default function App() {
  const sale = promoActive();

  return (
    <section className="pricing-section" aria-labelledby="pricing-heading">
      <div className="pricing-inner">
        <header className="pricing-head">
          <h2 id="pricing-heading">Choose Your Plan</h2>
          <p>One message you send is one prompt. Chat is unlimited on paid plans — the prompt allowance counts API use only. Every paid plan is arranged over WhatsApp — message us and we activate it by hand.</p>
        </header>

        <div className="cards">
          {PLANS.map((plan) => {
            const quoted = plan.priceTnd === 0 && !plan.free;
            const nowTnd = sale && !quoted && !plan.free ? promoPrice(plan.priceTnd) : plan.priceTnd;
            const nowUsd = sale && !quoted && !plan.free ? Math.round(plan.priceCents * 0.8) : plan.priceCents;
            return (
              <article key={plan.id} className={`card${plan.popular ? ' featured' : ''}`}>
                {plan.popular && <span className="badge">Most Popular</span>}
                <h3>{plan.name}</h3>
                <p className="card-desc">{plan.description}</p>
                {plan.free ? (
                  <p className="price">
                    <span className="price-big">Free</span>
                    <span className="price-note">30 messages a day, no card</span>
                  </p>
                ) : quoted ? (
                  <p className="price">
                    <span className="price-big">Let’s talk</span>
                    <span className="price-note">Priced to your volume, on a contract</span>
                  </p>
                ) : (
                  <p className="price">
                    <span className="price-big">{tnd(nowTnd)}</span>
                    <span className="price-usd">{usd(nowUsd)}</span>
                    {sale && <span className="price-was">{tnd(plan.priceTnd)}</span>}
                    <span className="price-per">/month</span>
                    {sale && <span className="price-promo">−20% until 31 December</span>}
                  </p>
                )}
                <ul className="features">
                  {plan.features.map((f) => (
                    <li key={f}><span className="feature-check"><Check /></span>{f}</li>
                  ))}
                </ul>
                <a className="card-cta" href={plan.free ? 'https://zaino-ai.com/sign-up' : waPlan(plan.name)} target="_blank" rel="noopener noreferrer">
                  {plan.free ? 'Start free' : quoted ? 'Talk on WhatsApp' : 'Message on WhatsApp'}
                </a>
              </article>
            );
          })}
        </div>
        <p className="payg">Ran out mid-month? Pay-as-you-go packs — 100 prompts for 6 DT, 250 for 13 DT, 500 for 24 DT, 1,000 for 44 DT — valid until the end of your period. Message us on WhatsApp.</p>
      </div>
    </section>
  );
}
