import React from 'react';
import zainoGlyph from './zaino-glyph-black.svg';

/** Editable reconstruction of Zaino AI's research team / careers section. */
export function ResearchTeam({
  statement = 'Zaino is applying for the Startup Act Tunisia pre-label.',
  image = '/images/startup-act.png',
  careersUrl = 'https://zaino-ai.com/about',
}) {
  return (
    <section className="research-section" aria-label="Research team and careers">
      <div className="research-card">
        <div className="research-copy">
          <div>
            <h3>{statement}</h3>
            <a className="careers-link" href={careersUrl}>Join us<span className="link-arrow" aria-hidden="true">→</span></a>
          </div>
        </div>
        <div className="research-photo"><img src={image} alt="" width="800" height="450" /><img className="research-logo" src={zainoGlyph} alt="Zaino AI" width="64" height="65" /></div>
      </div>
    </section>
  );
}

export default function App() {
  return <main><ResearchTeam /></main>;
}
