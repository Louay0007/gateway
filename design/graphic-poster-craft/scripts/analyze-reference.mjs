#!/usr/bin/env node
/**
 * Zero-Dependency Reference Image Analyzer (Node 22+)
 *
 * Extracts a high-contrast 3-color poster palette (--bg, --ink, --accent)
 * with WCAG contrast ratios from any reference image (.png/.jpg/.webp),
 * and optionally runs local `rembg` (BiRefNet) for a clean transparent cutout.
 *
 * Usage:
 *   node scripts/analyze-reference.mjs <image-path> [--mode dark|light|auto] [--cutout [output.png]] [--json]
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = { input: null, mode: 'auto', cutout: null, json: false, browser: process.env.CHROME_PATH || null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode') args.mode = argv[++i];
    else if (a === '--json') args.json = true;
    else if (a === '--browser') args.browser = argv[++i];
    else if (a === '--cutout') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) args.cutout = argv[++i];
      else args.cutout = true;
    } else if (!a.startsWith('-') && !args.input) args.input = a;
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

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function relativeLuminance(r, g, b) {
  const toLin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(c1, c2) {
  const l1 = relativeLuminance(c1[0], c1[1], c1[2]);
  const l2 = relativeLuminance(c2[0], c2[1], c2[2]);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

function saturation(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  return max === 0 ? 0 : (max - min) / max;
}

function mimeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

async function sampleImageColors(browserPath, imagePath) {
  const proc = spawn(
    browserPath,
    ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  const wsEndpoint = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Timed out launching headless browser.')), 15000);
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });

  const urlObj = new URL(wsEndpoint);
  const targets = await (await fetch(`http://${urlObj.host}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = Math.floor(Math.random() * 1e9);
      const onMsg = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id === id) {
          ws.removeEventListener('message', onMsg);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  try {
    const b64 = fs.readFileSync(imagePath).toString('base64');
    const dataUrl = `data:${mimeFor(imagePath)};base64,${b64}`;
    const evalRes = await send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const img = new Image();
        img.src = ${JSON.stringify(dataUrl)};
        await img.decode();
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const buckets = new Map();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const key = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4);
          const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
          cur.r += r; cur.g += g; cur.b += b; cur.n += 1;
          buckets.set(key, cur);
        }
        const colors = Array.from(buckets.values())
          .sort((a, b) => b.n - a.n)
          .slice(0, 16)
          .map((c) => ({ rgb: [Math.round(c.r / c.n), Math.round(c.g / c.n), Math.round(c.b / c.n)], count: c.n }));
        return { width: img.naturalWidth, height: img.naturalHeight, colors };
      })()`,
    });
    return evalRes.result.value;
  } finally {
    ws.close();
    proc.kill();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error('Usage: node analyze-reference.mjs <image-path> [--mode dark|light|auto] [--cutout [output.png]] [--json]');
    process.exit(1);
  }
  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Image not found: ${inputPath}`);
    process.exit(1);
  }

  const browserPath = findBrowser(args.browser);
  if (!browserPath) {
    console.error('Chrome or Edge is required. Pass --browser <path> or set CHROME_PATH.');
    process.exit(1);
  }

  const info = await sampleImageColors(browserPath, inputPath);
  const dominant = info.colors[0]?.rgb || [24, 24, 28];
  const avgLum = relativeLuminance(...dominant);
  const resolvedMode = args.mode === 'auto' ? (avgLum < 0.35 ? 'dark' : 'light') : args.mode;

  // Pick a vibrant accent with good visual separation from background
  const byVivid = [...info.colors].sort((a, b) => saturation(...b.rgb) - saturation(...a.rgb));
  const accentRgb = byVivid[0]?.rgb || [255, 77, 0];

  const bgRgb = resolvedMode === 'dark'
    ? dominant.map((c) => Math.round(c * 0.22 + 10))
    : dominant.map((c) => Math.round(238 + c * 0.06));

  const inkRgb = resolvedMode === 'dark' ? [247, 248, 250] : [18, 20, 24];

  const result = {
    source: inputPath,
    dimensions: { width: info.width, height: info.height },
    mode: resolvedMode,
    palette: {
      bg: rgbToHex(...bgRgb),
      ink: rgbToHex(...inkRgb),
      accent: rgbToHex(...accentRgb),
      dominant: rgbToHex(...dominant),
    },
    contrast: {
      inkOnBg: contrastRatio(inkRgb, bgRgb),
      accentOnBg: contrastRatio(accentRgb, bgRgb),
    },
    cutoutPath: null,
  };

  if (args.cutout) {
    const cutoutOut = typeof args.cutout === 'string'
      ? path.resolve(args.cutout)
      : path.join(path.dirname(inputPath), `${path.basename(inputPath, path.extname(inputPath))}.cutout.png`);
    const rembgCheck = spawnSync('rembg', ['i', '-m', 'birefnet-general', inputPath, cutoutOut], { stdio: 'inherit' });
    if (rembgCheck.status === 0) {
      result.cutoutPath = cutoutOut;
    } else {
      console.error('Note: `rembg` CLI not found. Install with `pip install "rembg[cli]"` for local BiRefNet cutouts.');
    }
  }

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Image: ${path.basename(inputPath)} (${info.width}x${info.height}) — ${resolvedMode.toUpperCase()} mode`);
    console.log(`Contrast: ink/bg ${result.contrast.inkOnBg}:1 | accent/bg ${result.contrast.accentOnBg}:1`);
    console.log('\n:root {');
    console.log(`  --bg: ${result.palette.bg};`);
    console.log(`  --ink: ${result.palette.ink};`);
    console.log(`  --accent: ${result.palette.accent};`);
    console.log('}');
    if (result.cutoutPath) console.log(`\nCutout saved -> ${result.cutoutPath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
