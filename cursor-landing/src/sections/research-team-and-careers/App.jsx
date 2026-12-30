import React from 'react';

/** Editable reconstruction of Zaino AI's research team / careers section. */
export function ResearchTeam({
  statement = 'Zaino AI is an applied research team focused on building the future of software development.',
  image = 'https://assets.21st.dev/42nd/studio/be565edc616191bf28a3084e6f4f00caee421ebbb91f179552adc5d7986919f3/team.jpg',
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
        <div className="research-photo"><img src={image} alt="" width="800" height="450" /></div>
      </div>
    </section>
  );
}

export default function App() {
  return <main><ResearchTeam /></main>;
}
