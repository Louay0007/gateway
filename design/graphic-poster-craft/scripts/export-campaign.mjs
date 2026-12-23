#!/usr/bin/env node
/**
 * Zero-dependency Multi-Format Campaign Exporter (Node 22+)
 *
 * Exports a complete multi-aspect billboarding campaign suite from a single poster HTML:
 *   - 3:4  -> 1080x1440 (Print / Social Feed)
 *   - 9:16 -> 1080x1920 (Story / Reel / Vertical Display)
 *   - 1:1  -> 1080x1080 (Square Album / Social Tile)
 *   - 16:9 -> 1920x1080 (Widescreen Banner / Hero Billboard)
 *
 * Sets `document.documentElement.dataset.format` to each format key so posters with
 * `[data-format="9:16"]` CSS rules reflow natively; for fixed-size posters, cleanly frames
 * the artboard onto a color-matched ambient backdrop canvas without stretching or distortion.
 *
 * Usage:
 *   node scripts/export-campaign.mjs <input.html> [--out-dir campaign/] [--formats 3:4,9:16,1:1,16:9] [--scale 2]
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FORMAT_MAP = {
  '3:4':  { slug: '3x4-feed',    width: 1080, height: 1440 },
  '9:16': { slug: '9x16-story',  width: 1080, height: 1920 },
  '1:1':  { slug: '1x1-square',  width: 1080, height: 1080 },
  '16:9': { slug: '16x9-banner', width: 1920, height: 1080 },
};

function parseArgs(argv) {
  const args = {
    input: null,
    outDir: null,
    formats: ['3:4', '9:16', '1:1', '16:9'],
    scale: 2,
    browser: process.env.CHROME_PATH || null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out-dir' || a === '-o') args.outDir = argv[++i];
    else if (a === '--formats') args.formats = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--scale') args.scale = Number(argv[++i]);
    else if (a === '--browser') args.browser = argv[++i];
    else if (!a.startsWith('-') && !args.input) args.input = a;
  }
  return args;
}

function findBrowser(explicitPath) {
  if (explicitPath && fs.existsSync(explicitPath)) return explicitPath;
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ]
    : process.platform === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        for (const fn of [...this.events.get(msg.method)]) fn(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  once(method) {
    return new Promise((resolve) => {
      if (!this.events.has(method)) this.events.set(method, []);
      const arr = this.events.get(method);
      const h = (p) => { const idx = arr.indexOf(h); if (idx >= 0) arr.splice(idx, 1); resolve(p); };
      arr.push(h);
    });
  }
  close() { this.ws.close(); }
}

async function launchBrowser(browserPath) {
  const proc = spawn(
    browserPath,
    [
      '--headless=new',
      '--use-gl=angle',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--allow-file-access-from-files',
      '--no-sandbox',
      '--hide-scrollbars',
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
  const wsEndpoint = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for DevTools URL.\n${stderr}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Browser exited (${code}).\n${stderr}`)); });
  });
  const urlObj = new URL(wsEndpoint);
  const targets = await (await fetch(`http://${urlObj.host}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  if (!pageTarget) throw new Error('No page target found.');
  return { proc, pageWsUrl: pageTarget.webSocketDebuggerUrl };
}

async function exportCampaign() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error('Usage: node scripts/export-campaign.mjs <input.html> [--out-dir campaign/] [--formats 3:4,9:16,1:1,16:9] [--scale 2]');
    process.exit(1);
  }
  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outDir = args.outDir ? path.resolve(args.outDir) : path.join(path.dirname(inputPath), `${baseName}-campaign`);
  fs.mkdirSync(outDir, { recursive: true });

  const browserPath = findBrowser(args.browser);
  if (!browserPath) {
    console.error('Chrome or Edge not found. Pass --browser <path> or set CHROME_PATH.');
    process.exit(1);
  }

  const { proc, pageWsUrl } = await launchBrowser(browserPath);
  const cdp = new CDPClient(pageWsUrl);

  try {
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    for (const fmtKey of args.formats) {
      const spec = FORMAT_MAP[fmtKey];
      if (!spec) {
        console.warn(`Skipping unknown format "${fmtKey}" (supported: ${Object.keys(FORMAT_MAP).join(', ')})`);
        continue;
      }

      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: spec.width,
        height: spec.height,
        deviceScaleFactor: args.scale,
        mobile: false,
      });

      const loadDone = cdp.once('Page.loadEventFired');
      await cdp.send('Page.navigate', { url: pathToFileURL(inputPath).href });
      await loadDone;

      await cdp.send('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          document.documentElement.dataset.format = '${fmtKey}';
          if (document.fonts && document.fonts.ready) await document.fonts.ready;
          await Promise.all(Array.from(document.images || []).map((img) => img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
          if (window.__POSTER_READY__) {
            await Promise.race([Promise.resolve(window.__POSTER_READY__), new Promise((r) => setTimeout(r, 12000))]);
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

          const poster = document.querySelector('#poster');
          if (!poster) return;
          const r = poster.getBoundingClientRect();
          const targetW = ${spec.width}, targetH = ${spec.height};

          // If the poster did not natively reflow to targetW x targetH via [data-format], frame it cleanly on a color-matched ambient stage
          if (Math.abs(r.width - targetW) > 8 || Math.abs(r.height - targetH) > 8) {
            const bgCol = getComputedStyle(poster).backgroundColor || '#0D0E12';
            document.body.style.margin = '0';
            document.body.style.padding = '0';
            document.body.style.width = targetW + 'px';
            document.body.style.height = targetH + 'px';
            document.body.style.overflow = 'hidden';
            document.body.style.display = 'grid';
            document.body.style.placeItems = 'center';
            document.body.style.background = 'radial-gradient(ellipse 80% 80% at 50% 50%, ' + bgCol + ' 0%, #050507 100%)';

            const pad = Math.min(targetW, targetH) * 0.045;
            const scale = Math.min((targetW - pad * 2) / r.width, (targetH - pad * 2) / r.height);
            poster.style.transformOrigin = 'center center';
            poster.style.transform = 'scale(' + scale.toFixed(4) + ')';
            poster.style.boxShadow = '0 30px 90px rgba(0, 0, 0, 0.55)';
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        })()`,
      });

      const outFile = path.join(outDir, `${baseName}-${spec.slug}.png`);
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
        clip: { x: 0, y: 0, width: spec.width, height: spec.height, scale: 1 },
      });
      fs.writeFileSync(outFile, Buffer.from(shot.data, 'base64'));
      console.log(`Exported [${fmtKey}] ${spec.width * args.scale}x${spec.height * args.scale} PNG -> ${outFile}`);
    }
  } finally {
    cdp.close();
    proc.kill();
  }
}

exportCampaign().catch((err) => {
  console.error(err);
  process.exit(1);
});
