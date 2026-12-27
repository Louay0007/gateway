import { SiClaudecode, SiCurl, SiCursor, SiLangchain, SiN8N, SiOpencode, SiPython, SiZedindustries } from 'react-icons/si';

const CodexIcon = () => <img src="/logos/openai-blossom.svg" alt="" />;

const integrations = [
  { name: 'Cursor', x: 599, y: 239, Icon: SiCursor, color: '#000' },
  { name: 'Claude Code', x: 659, y: 119, Icon: SiClaudecode, color: '#d97757' },
  { name: 'OpenCode', x: 659, y: 299, Icon: SiOpencode, color: '#211e1e' },
  { name: 'Codex', x: 779, y: 59, Icon: CodexIcon },
  { name: 'Zed', x: 899, y: 119, Icon: SiZedindustries, color: '#084ccf' },
  { name: 'LangChain', x: 659, y: 239, Icon: SiLangchain, color: '#1c3c3c' },
  { name: 'n8n', x: 899, y: 239, Icon: SiN8N, color: '#ea4b71' },
  { name: 'Python SDK', x: 1019, y: 119, Icon: SiPython, color: '#3776ab' },
  { name: 'curl', x: 1079, y: 359, Icon: SiCurl, color: '#073551' },
];
const emptyCells = [[539,119],[599,359],[719,359],[779,119],[959,359],[1019,299]];

export default function App() {
  return <main>
    <section className="integrations" aria-labelledby="integrations-title">
      <div className="section-inner">
        <div className="graphic">
          <div className="grid-plane">
            <svg className="grid-lines" width="100%" height="100%" aria-hidden="true">
              <defs><pattern id="integration-grid" x="-1" y="-1" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M 60 0 L 0 0 0 60" fill="transparent" stroke="currentColor" strokeWidth="2" /></pattern></defs>
              <rect width="100%" height="100%" fill="url(#integration-grid)" />
            </svg>
            <div className="tiles">
              {integrations.map(({name,x,y,Icon,color})=><div key={name} className="tile logo-tile" role="img" aria-label={name} title={name} style={{left:x,top:y,color}}><Icon aria-hidden="true" /><div className="tile-border" /></div>)}
              <div className="tile hub-tile" role="img" aria-label="Zaino AI" style={{left:769,top:229}}><img src="/logo/zaino-icon.svg" alt="" /></div>
              {emptyCells.map(([x,y])=><div key={`${x}-${y}`} className="tile empty-tile" aria-hidden="true" style={{left:x,top:y}}><div className="tile-border" /></div>)}
            </div>
          </div>
        </div>
        <div className="copy">
          <h2 id="integrations-title">Zaino AI works with your tools</h2>
          <p>Point Claude Code, Codex, Cursor or your own code at Zaino AI. One key and one base URL, billed in dinars.</p>
          <div className="cta-row"><a className="explore" href="/connect">Connect your tool</a></div>
        </div>
        <div className="mobile-spacer" />
      </div>
    </section>
  </main>;
}
