/** Editable testimonial content, kept separate from presentation. */
const message = {
  text: "I built Zaino AI to give developers a coding agent that runs on their own computer, reads the code, runs the tests and shows what it changed. Create your key, open the app and start building. Then tell me what it should do better.",
  name: 'Louay Rjili',
  role: 'CEO, Zaino AI',
};

function DotPattern() {
  return <div className="dot-field" aria-hidden="true">
    <svg width="100%" height="100%">
      <defs><pattern id="testimonial-dots" x="-1" y="-1" width="12" height="12" patternUnits="userSpaceOnUse">
        <rect x="1" y="1" width="2" height="2" fill="currentColor" />
      </pattern></defs>
      <rect width="100%" height="100%" fill="url(#testimonial-dots)" />
    </svg>
  </div>;
}

export default function App() {
  return <main className="section-shell"><div className="section-frame">
    <section className="testimonial" aria-label="A message from the CEO of Zaino AI">
      <DotPattern />
      <div className="testimonial-content">
        <div className="quote-wrap"><p className="quote">“{message.text}”</p></div>
        <div className="attribution">
          <div className="company-logo"><img src="/logo/zaino-icon.svg" alt="Zaino AI logo" draggable="false" /></div>
          <span className="person-name">{message.name}</span>
          <span className="person-role">{message.role}</span>
          <span className="portrait" role="img" aria-label={message.name} />
        </div>
      </div>
    </section>
  </div></main>;
}
