const WA = 'https://wa.me/21656794578';

const anchors = [
  { label: 'Free', value: '30/day', note: 'no card' },
  { label: 'Zaino Pro', value: '32 DT', note: '$12.80 · was 40 DT' },
  { label: 'Zaino Max', value: '56 DT', note: '$23.20 · was 70 DT' },
  { label: 'Enterprise', value: "Let's talk", note: 'contract & invoice' },
];

const miniFaq = [
  {
    q: 'Is there a free plan?',
    a: 'Yes. Every account can chat 30 messages a day on the Fast and Smart models, with no card. The free tier has no API keys; those are a paid feature.',
  },
  {
    q: 'What is a prompt?',
    a: 'One message you send to the API is one prompt — a tool call, a retried request and a replayed conversation all cost nothing extra. Chat is unlimited on a paid plan and never counts against it.',
  },
  {
    q: 'How do I pay from Tunisia?',
    a: 'Write to us on WhatsApp and we will agree the plan and take the payment, then activate it by hand. Prices in dinars are shown alongside the dollar price, and neither is derived from a floating rate.',
  },
];

export function DownloadCallToAction() {
  return (
    <section className="download-cta" aria-labelledby="download-title">
      <div className="container">
        <div className="content">
          <h2 id="download-title">Try Zaino AI now.</h2>
          <div className="actions">
            <a className="button desktop" href="https://zaino-ai.com/download">
              Download for macOS<span className="button-icon download-icon" aria-hidden="true">⤓</span>
            </a>
            <a className="button mobile" href="https://zaino-ai.com/sign-in">
              Get started<span className="button-icon" aria-hidden="true">→</span>
            </a>
          </div>

          <p className="promo">
            <span className="promo-badge">December</span>
            <strong>20% off every plan</strong> — until 31 December. New checkouts only.
          </p>

          <ul className="price-anchor" aria-label="Plans at a glance">
            {anchors.map((a) => (
              <li key={a.label}>
                <span className="anchor-label">{a.label}</span>
                <span className="anchor-value">{a.value}</span>
                <span className="anchor-note">{a.note}</span>
              </li>
            ))}
          </ul>
          <p className="anchor-foot">
            One message you send is one prompt. Every paid plan is arranged over{' '}
            <a href={WA} target="_blank" rel="noopener noreferrer">WhatsApp</a> — message us and we activate it by hand.
          </p>

          <div className="mini-faq">
            <h3>Questions about pricing</h3>
            {miniFaq.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  return <main><DownloadCallToAction /></main>;
}
