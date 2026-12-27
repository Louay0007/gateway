'use client';

import { useEffect, useState } from 'react';
import Navigation from '../navigation/App.jsx';
import '../navigation/style.css';
import './style.css';
import ZainoFooter from '../../zaino-footer';

const IMAGE = 'ghcr.io/louay0007/zaino-ai:latest';
// The app signs the browser in by itself, so the port must stay on 127.0.0.1.
const run = (folder) => `docker run -d --name zaino-ai --restart unless-stopped -p 127.0.0.1:8000:8000 -e AGENT_CANVAS_ALLOW_LAN_SESSION_KEY=true -v zaino-ai-data:/home/zaino/.zaino -v "${folder}:/projects" ${IMAGE}`;
const UPDATE = ['docker rm -f zaino-ai', `docker pull ${IMAGE}`];

const PLATFORMS = [
  {
    id: 'mac', name: 'macOS', note: 'Apple Silicon and Intel', logo: 'apple',
    docker: ['Get Docker Desktop', 'https://docs.docker.com/desktop/setup/install/mac-install/'],
    commands: [['Terminal', run('$HOME/ZainoProjects')]],
  },
  {
    id: 'windows', name: 'Windows', note: 'PowerShell or Command Prompt', logo: 'windows11',
    docker: ['Get Docker Desktop', 'https://docs.docker.com/desktop/setup/install/windows-install/'],
    commands: [
      ['PowerShell (the line starts with PS)', run('$HOME/ZainoProjects')],
      ['Or Command Prompt (the line starts with C:\\)', run('%USERPROFILE%\\ZainoProjects')],
    ],
  },
  {
    id: 'linux', name: 'Linux', note: 'x86-64 and ARM64', logo: 'linux',
    docker: ['Get Docker Engine', 'https://docs.docker.com/engine/install/'],
    commands: [
      ['First, once: give the app your projects folder', 'mkdir -p ~/ZainoProjects && sudo chown 10001:$(id -g) ~/ZainoProjects && sudo chmod 2775 ~/ZainoProjects'],
      ['Then start the app', run('$HOME/ZainoProjects')],
    ],
  },
];

function Command({ label, code }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="command">
      <div className="command-head">
        <span>{label}</span>
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <pre tabIndex={0}><code>{code}</code></pre>
    </div>
  );
}

export default function Download() {
  const [selected, setSelected] = useState('mac');
  useEffect(() => {
    const agent = navigator.userAgent;
    if (agent.includes('Windows')) setSelected('windows');
    else if (agent.includes('Linux') && !agent.includes('Android')) setSelected('linux');
  }, []);
  const platform = PLATFORMS.find((p) => p.id === selected);

  return (
    <main className="bg-white text-neutral-900">
      <div className="navigation-root" style={{ isolation: 'isolate' }}>
        <Navigation />
      </div>
      <div className="download-root">
        <header className="intro">
          <img src="/images/desktop/os/docker.svg" alt="Docker" width="56" height="56" />
          <h1>Download Zaino AI</h1>
          <p>One Docker command. No installer. It runs on your computer and opens in your browser.</p>
        </header>

        <div className="platforms" role="group" aria-label="Your system">
          {PLATFORMS.map((p) => (
            <button key={p.id} type="button" aria-pressed={p.id === selected} onClick={() => setSelected(p.id)}>
              <img src={`/images/desktop/os/${p.logo}.svg`} alt="" width="32" height="32" />
              <strong>{p.name}</strong>
              <small>{p.note}</small>
            </button>
          ))}
        </div>

        <ol className="steps">
          <li>
            <h2>Install Docker</h2>
            <p>Install it once, then open it. <a href={platform.docker[1]} target="_blank" rel="noreferrer">{platform.docker[0]} ↗</a></p>
          </li>
          <li>
            <h2>Paste and press Enter</h2>
            {platform.commands.map(([label, code]) => <Command key={label} label={label} code={code} />)}
            {selected === 'linux' && <p>If Docker says “permission denied”, put <code>sudo</code> before <code>docker</code>.</p>}
          </li>
          <li>
            <h2>Open the app</h2>
            <p>Wait a minute, open <a href="http://localhost:8000" target="_blank" rel="noreferrer">localhost:8000</a> and paste your API key. <a href="/sign-up">Get a key</a></p>
            <p>Your work goes in the <code>ZainoProjects</code> folder in your home folder.</p>
          </li>
        </ol>

        <section className="update">
          <h2>Update</h2>
          <p>Run these two, then the start command from step 2 again. Your chats and settings stay.</p>
          {UPDATE.map((code) => <Command key={code} label="Any system" code={code} />)}
        </section>
      </div>
      <div className="light-surface">
        <ZainoFooter onDark={false} />
      </div>
    </main>
  );
}
