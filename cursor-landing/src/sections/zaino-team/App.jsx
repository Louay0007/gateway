import React, { useEffect, useRef, useState } from 'react';

/* Data fetched from the portal landing page team section
   (portal/components/ui/team-showcase.tsx — DEFAULT_MEMBERS). */
const MEMBERS = [
  { id: 'louay', name: 'Louay Rjili', role: 'CEO — Executive Lead', linkedin: 'https://www.linkedin.com/in/louay-rjili-26401a33a/', image: '/images/team/louay-rjili.png' },
  { id: 'youssef', name: 'Youssef Chaaben', role: 'CPO — Product Lead', linkedin: 'https://www.linkedin.com/in/youssef-chaaben-7855a2399/', image: '/images/team/youssef-chaaben.png' },
  { id: 'mohamed', name: 'Mohamed Ben Tkhayat', role: 'CMO — Marketing Lead', linkedin: 'https://www.linkedin.com/in/mohamed-ben-tkhayat-b681ab2a2/', image: '/images/team/mohamed-ben-tkhayat.jpg' },
  { id: 'rayen', name: 'Rayen Dellai', role: 'CBO — Business Lead', linkedin: 'https://www.linkedin.com/in/rayen-dellai-9688a4261/', image: '/images/team/rayen-dellai.png' },
  { id: 'jassem', name: 'Jassem Sghaier', role: 'CTO — Technical Lead', linkedin: 'https://www.linkedin.com/in/jassem-sghaier-0a4373263/', image: '/images/team/jassem-sghaier.png' },
];

export default function App() {
  const rootRef = useRef(null);
  const [activeId, setActiveId] = useState(null);

  /* Entrance: reveal once, when the section is actually on screen. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          root.classList.add('is-in');
          io.disconnect();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(root);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={rootRef} className="team-section" aria-labelledby="team-heading">
      <div className="team-inner">
        <header className="team-head">
          <h2 id="team-heading">
            The people behind Zaino.
            <span>Built by a small, hands-on team.</span>
          </h2>
          <p className="team-body">
            Design, engineering and operations — the same people you talk to when you need us.
          </p>
        </header>

        <div className="team-accordion" onMouseLeave={() => setActiveId(null)}>
          {MEMBERS.map((m) => (
            <a
              key={m.id}
              className={`team-panel${activeId === m.id ? ' is-active' : ''}`}
              href={m.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${m.name}, ${m.role} — LinkedIn`}
              onMouseEnter={() => setActiveId(m.id)}
              onFocus={() => setActiveId(m.id)}
              onBlur={() => setActiveId(null)}
            >
              <img src={m.image} alt={m.name} width="800" height="800" loading="lazy" />
              <span className="team-vertical" aria-hidden="true">{m.name}</span>
              <span className="team-info">
                <span className="team-info-name">{m.name}</span>
                <span className="team-info-role">{m.role}</span>
                <span className="team-info-link">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5ZM.22 8.16h4.56V24H.22V8.16Zm7.02 0h4.37v2.17h.06c.61-1.15 2.1-2.37 4.32-2.37 4.62 0 5.47 3.04 5.47 7V24h-4.55v-8.57c0-2.04-.04-4.68-2.85-4.68-2.86 0-3.3 2.23-3.3 4.54V24H7.24V8.16Z" />
                  </svg>
                  LinkedIn
                  <svg className="team-arrow" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9" /></svg>
                </span>
              </span>
            </a>
          ))}
        </div>

        <p className="team-foot">Five people. One team. No ticket queue.</p>
      </div>
    </section>
  );
}
