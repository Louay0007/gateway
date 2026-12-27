const quote = 'My job is to make sure the agent is something you can trust with real code. Zaino AI runs on your own computer, shows every file it reads and every change it makes, and runs your tests before it calls the work done. Read the diff, push back, and tell us where it falls short.';

export default function App() {
  return (
    <main className="testimonial-section" aria-label="A message from the CTO of Zaino AI">
      <div className="section-frame">
        <article className="testimonial">
          <div className="dot-field" aria-hidden="true">
            <svg width="100%" height="100%">
              <defs><pattern id="testimonial-dots" x="-1" y="-1" width="12" height="12" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="2" height="2" fill="currentColor" /></pattern></defs>
              <rect width="100%" height="100%" fill="url(#testimonial-dots)" />
            </svg>
          </div>
          <div className="testimonial-content">
            <blockquote><p>“{quote}”</p></blockquote>
            <div className="attribution">
              <div className="company-logo"><img src="/logo/zaino-icon.svg" alt="Zaino AI logo" draggable="false" /></div>
              <span className="person-name">Jassem Sghaier</span>
              <span className="person-role">CTO, Zaino AI</span>
              <img className="portrait" src="/images/team/jassem-sghaier.png" width="64" height="64" alt="Jassem Sghaier" />
            </div>
          </div>
        </article>
        <div className="section-tail" aria-hidden="true" />
      </div>
    </main>
  );
}
