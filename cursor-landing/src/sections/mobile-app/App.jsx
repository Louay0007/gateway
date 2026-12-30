import React, { useState } from 'react';

const MODELS = ['Fast', 'Smart', 'Frontier', 'Fable'];

function Phone() {
  const [model, setModel] = useState('Fast');
  const [open, setOpen] = useState(false);
  return (
    <div className="phone" role="img" aria-label="Zaino AI mobile app start chatting screen">
      <div className="phone-screen">
        <div className="island" />
        <div className="statusbar">
          <span>22:57</span>
          <span className="status-icons" aria-hidden="true">
            <svg width="18" height="11" viewBox="0 0 18 11" fill="currentColor"><circle cx="2" cy="8.5" r="1.4" opacity=".35"/><circle cx="6" cy="8.5" r="1.4" opacity=".35"/><circle cx="10" cy="8.5" r="1.4" opacity=".35"/><circle cx="14" cy="8.5" r="1.4"/></svg>
            <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor"><path d="M8.5 11.4 1.4 4.6a11.5 11.5 0 0 1 14.2 0L8.5 11.4Z"/><path d="M8.5 8.2 5.2 4.9a7.6 7.6 0 0 1 6.6 0L8.5 8.2Z" opacity=".55"/><circle cx="8.5" cy="10.2" r="1.1"/></svg>
            <svg width="25" height="12" viewBox="0 0 25 12" fill="none"><rect x=".5" y=".5" width="21" height="11" rx="3.5" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor"/><path d="M23.6 4.2v3.6a1.8 1.8 0 0 0 0-3.6Z" fill="currentColor" opacity=".45"/></svg>
          </span>
        </div>
        <header className="app-header">
          <button type="button" className="icon-btn" aria-label="Open menu">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 5.5h14M3 10h14M3 14.5h14"/></svg>
          </button>
          <div className="model-wrap">
            <button type="button" className="model-pill" aria-expanded={open} onClick={() => setOpen(!open)}>
              {model}
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 5.5 7 9l3.5-3.5"/></svg>
            </button>
            {open && (
              <div className="model-menu" role="menu">
                {MODELS.map((m) => (
                  <button key={m} type="button" role="menuitem" className={m === model ? 'active' : ''} onClick={() => { setModel(m); setOpen(false); }}>{m}</button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="icon-btn" aria-label="Toggle visibility">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12S5.8 5.5 12 5.5 21.5 12 21.5 12 18.2 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/></svg>
          </button>
        </header>
        <div className="empty-state">
          <p>Start chatting</p>
        </div>
        <div className="composer">
          <button type="button" className="composer-plus" aria-label="Attach">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 4v12M4 10h12"/></svg>
          </button>
          <span className="composer-placeholder">Ask Zaino AI</span>
          <button type="button" className="composer-mic" aria-label="Voice input">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/></svg>
          </button>
          <button type="button" className="voice-btn" aria-label="Voice mode">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><rect x="1.5" y="7" width="2" height="4" rx="1"/><rect x="4.8" y="5" width="2" height="8" rx="1"/><rect x="8.1" y="3" width="2" height="12" rx="1"/><rect x="11.4" y="5" width="2" height="8" rx="1"/><rect x="14.7" y="7" width="2" height="4" rx="1"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <main>
      <section className="mobile-section">
        <div className="section-card">
          <div className="visual"><Phone /></div>
          <div className="copy">
            <h1>Zaino AI, in your pocket</h1>
            <p>Chat with Fast, Smart, Frontier and Fable from anywhere. 30 free messages a day, no card — the same account, the same key, the same models as the web.</p>
            <span className="coming-soon">Mobile app <span className="soon-badge">Coming soon</span></span>
          </div>
        </div>
      </section>
    </main>
  );
}
