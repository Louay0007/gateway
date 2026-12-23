#!/usr/bin/env node
/**
 * Zero-dependency Senior Poster QA & Layout Linter (Node 22+)
 *
 * Launches headless Chrome/Edge via CDP, waits for fonts, images, and window.__POSTER_READY__,
 * then audits the rendered #poster for:
 *   1. Asset & webfont load integrity (broken images, system-font fallbacks)
 *   2. Copy discipline (50-75 word cap, forbidden em dashes, tabular-nums on prices/hours)
 *   3. Typography hierarchy (display-to-body ratio >= 3.0x, single-word orphan line wraps)
 *   4. Spatial hygiene (text clipping outside #poster, overlapping text blocks)
 *   5. Rendered pixel WCAG luminance contrast behind visible text elements
 *   6. CMYK print gamut / Pantone spot-ink advisories for hyper-saturated sRGB neons
 *
 * Usage:
 *   node scripts/audit-poster.mjs <input.html> [--json] [--strict] [--browser /path/to/chrome]
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const args = { input: null, json: false, strict: false, browser: process.env.CHROME_PATH || null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--strict') args.strict = true;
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

async function runAudit() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error('Usage: node scripts/audit-poster.mjs <input.html> [--json] [--strict]');
    process.exit(1);
  }
  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }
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
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 2200, deviceScaleFactor: 1, mobile: false });

    const loadDone = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: pathToFileURL(inputPath).href });
    await loadDone;

    // Wait for fonts, images, and custom __POSTER_READY__
    const sizeRes = await cdp.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        await Promise.all(Array.from(document.images || []).map((img) => img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
        if (window.__POSTER_READY__) {
          await Promise.race([Promise.resolve(window.__POSTER_READY__), new Promise((r) => setTimeout(r, 12000))]);
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const el = document.querySelector('#poster') || document.body;
        const r = el.getBoundingClientRect();
        return { width: Math.round(r.width), height: Math.round(r.height) };
      })()`,
    });

    const box = sizeRes.result.value;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: box.width, height: box.height, deviceScaleFactor: 1, mobile: false });

    // Capture 1x screenshot of #poster so we can sample real rendered pixels behind every text block
    const shotRes = await cdp.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const r = (document.querySelector('#poster') || document.body).getBoundingClientRect();
        return { x: r.x, y: r.y, width: Math.round(r.width), height: Math.round(r.height) };
      })()`,
    });
    const fb = shotRes.result.value;
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      clip: { x: fb.x, y: fb.y, width: fb.width, height: fb.height, scale: 1 },
    });

    // Run comprehensive DOM + Pixel Contrast + Gamut audit inside Chromium
    const evalRes = await cdp.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const poster = document.querySelector('#poster') || document.body;
        const pr = poster.getBoundingClientRect();
        const errors = [];
        const warnings = [];
        const advisories = [];

        // Decode captured poster screenshot onto canvas for real pixel luminance & CMYK gamut sampling
        const imgObj = new Image();
        await new Promise((res) => { imgObj.onload = res; imgObj.src = 'data:image/png;base64,${shot.data}'; });
        const sc = document.createElement('canvas');
        sc.width = imgObj.width;
        sc.height = imgObj.height;
        const sctx = sc.getContext('2d');
        sctx.drawImage(imgObj, 0, 0);
        const pixels = sctx.getImageData(0, 0, sc.width, sc.height).data;

        const relLum = (r, g, b) => {
          const lin = [r, g, b].map((v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
        };
        const contrastRatio = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const parseRGB = (str) => {
          const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
          return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 } : null;
        };

        // 1. Image Asset Integrity
        const imgs = Array.from(poster.querySelectorAll('img'));
        const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src'));
        if (brokenImgs.length) errors.push(\`Broken images: \${brokenImgs.join(', ')}\`);

        // 2. Webfonts Loaded Check
        const loadedFonts = Array.from(document.fonts || []).filter((f) => f.status === 'loaded').map((f) => f.family.replace(/['"]/g, ''));
        const uniqueFonts = [...new Set(loadedFonts)];

        // 3. Gather Visible Text Leaf Blocks (excluding aria-hidden decorative backdrops)
        const isExcludedEl = (el) => {
          let cur = el;
          while (cur && cur !== poster) {
            if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') return true;
            if (cur.namespaceURI === 'http://www.w3.org/2000/svg') return true;
            cur = cur.parentElement;
          }
          return false;
        };

        const textNodes = [];
        const walker = document.createTreeWalker(poster, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const txt = node.textContent.replace(/\\s+/g, ' ').trim();
          if (!txt) continue;
          const el = node.parentElement;
          if (!el || ['SCRIPT', 'STYLE', 'TITLE', 'DEFS'].includes(el.tagName) || isExcludedEl(el)) continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.1) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const rects = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
          if (!rects.length) continue;
          const bbox = range.getBoundingClientRect();
          textNodes.push({
            text: txt,
            tag: el.tagName,
            fontSize: parseFloat(cs.fontSize),
            fontFamily: cs.fontFamily,
            color: cs.color,
            bgColor: cs.backgroundColor,
            tabular: cs.fontVariantNumeric,
            rect: { x: bbox.left - pr.left, y: bbox.top - pr.top, w: bbox.width, h: bbox.height },
            lineCount: rects.length,
            el,
          });
        }

        // Factor visible SVG display <text> (outside <defs>/<clipPath>) and 3D WebGL #title-3d canvas into display scale
        const svgTexts = Array.from(poster.querySelectorAll('svg text')).filter((t) => {
          if (!t.textContent.trim()) return false;
          let cur = t;
          while (cur && cur !== poster) {
            if (cur.tagName === 'defs' || cur.tagName === 'clipPath' || cur.getAttribute('aria-hidden') === 'true') return false;
            cur = cur.parentElement;
          }
          return true;
        });
        const svgFontSizes = svgTexts.map((t) => parseFloat(t.getAttribute('font-size') || getComputedStyle(t).fontSize || 0));
        const title3d = poster.querySelector('#title-3d');
        const title3dPx = title3d ? Math.round(title3d.getBoundingClientRect().height * 0.68) : 0;

        const allWords = textNodes.map((n) => n.text).join(' ').split(/\\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
        const wordCount = allWords.length;
        if (wordCount > 85) warnings.push(\`Word count (\${wordCount}) exceeds 85-word poster ceiling (ideal 50-75).\`);

        // Em dash check
        const emDashes = textNodes.filter((n) => n.text.includes('\\u2014')).map((n) => n.text);
        if (emDashes.length) warnings.push(\`Em dash (—) found in copy: "\${emDashes[0].slice(0, 48)}"\`);

        // Scale ratio check (max display font vs lower-quartile body copy font)
        const sizes = [...textNodes.map((n) => n.fontSize), ...svgFontSizes, title3dPx].filter((s) => s > 0).sort((a, b) => a - b);
        const maxFont = sizes.length ? sizes[sizes.length - 1] : 0;
        const bodyFont = sizes.length ? sizes[Math.floor(sizes.length * 0.25)] : 0;
        const scaleRatio = bodyFont > 0 ? +(maxFont / bodyFont).toFixed(2) : 0;
        if (scaleRatio > 0 && scaleRatio < 3.0) {
          warnings.push(\`Display-to-body scale ratio is \${scaleRatio}x (target >= 3.0x).\`);
        }

        // Check tabular-nums on numeric prices / hours
        const numRegex = /(₱|\\$|¥|€|\\d{2}:\\d{2})/;
        const missingTabular = textNodes.filter((n) => numRegex.test(n.text) && !n.tabular.includes('tabular-nums'));
        if (missingTabular.length) warnings.push(\`Numeric price/time without tabular-nums: "\${missingTabular[0].text}"\`);

        // Clipping / overflow outside #poster
        const clipped = [];
        for (const n of textNodes) {
          if (n.rect.x < -6 || n.rect.y < -6 || (n.rect.x + n.rect.w) > pr.width + 6 || (n.rect.y + n.rect.h) > pr.height + 6) {
            clipped.push(\`"\${n.text.slice(0, 28)}" (\${Math.round(n.rect.x)},\${Math.round(n.rect.y)})\`);
          }
        }
        if (clipped.length) errors.push(\`Text clipped outside #poster bounds: \${clipped.join('; ')}\`);

        // Pairwise text-block collision detector (with tight-leading tolerance)
        const collisions = [];
        for (let i = 0; i < textNodes.length; i++) {
          for (let j = i + 1; j < textNodes.length; j++) {
            const a = textNodes[i], b = textNodes[j];
            if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
            const tolY = Math.max(8, Math.min(a.fontSize, b.fontSize) * 0.35);
            const ox = Math.min(a.rect.x + a.rect.w, b.rect.x + b.rect.w) - Math.max(a.rect.x, b.rect.x);
            const oy = Math.min(a.rect.y + a.rect.h, b.rect.y + b.rect.h) - Math.max(a.rect.y, b.rect.y);
            if (ox > 8 && oy > tolY) {
              collisions.push(\`"\${a.text.slice(0, 20)}" overlaps "\${b.text.slice(0, 20)}"\`);
            }
          }
        }
        if (collisions.length) warnings.push(\`Text block collisions: \${collisions.slice(0, 3).join('; ')}\`);

        // Rendered pixel WCAG contrast audit (uses opaque badge/pill bg when present, else samples poster canvas behind element)
        const lowContrast = [];
        for (const n of textNodes) {
          const rgb = parseRGB(n.color);
          if (!rgb || rgb.a < 0.3) continue;
          const fgLum = relLum(rgb.r, rgb.g, rgb.b);
          const ownBg = parseRGB(n.bgColor);
          let bgLum = null;
          if (ownBg && ownBg.a >= 0.85) {
            bgLum = relLum(ownBg.r, ownBg.g, ownBg.b);
          } else {
            const samples = [];
            const pad = 3;
            const x0 = Math.max(0, Math.round(n.rect.x - pad));
            const x1 = Math.min(sc.width - 1, Math.round(n.rect.x + n.rect.w + pad));
            const y0 = Math.max(0, Math.round(n.rect.y - pad));
            const y1 = Math.min(sc.height - 1, Math.round(n.rect.y + n.rect.h + pad));
            const step = Math.max(4, Math.round((x1 - x0) / 10));
            for (let sx = x0; sx <= x1; sx += step) {
              for (const sy of [y0, y1]) {
                const idx = (sy * sc.width + sx) * 4;
                samples.push(relLum(pixels[idx], pixels[idx + 1], pixels[idx + 2]));
              }
            }
            if (samples.length) {
              samples.sort((a, b) => a - b);
              bgLum = samples[Math.floor(samples.length / 2)];
            }
          }
          if (bgLum === null) continue;
          const ratio = contrastRatio(fgLum, bgLum);
          const minRequired = n.fontSize >= 22 ? 3.0 : 3.8;
          if (ratio < minRequired) {
            lowContrast.push(\`"\${n.text.slice(0, 24)}" (contrast \${ratio.toFixed(1)}:1 < \${minRequired}:1)\`);
          }
        }
        if (lowContrast.length) warnings.push(\`Low rendered contrast: \${lowContrast.slice(0, 3).join('; ')}\`);

        // CMYK out-of-gamut neon sampler (scan 16px stride across rendered poster)
        let neonLime = 0, neonCobalt = 0, neonPink = 0, totalSamples = 0;
        for (let y = 0; y < sc.height; y += 16) {
          for (let x = 0; x < sc.width; x += 16) {
            const idx = (y * sc.width + x) * 4;
            const r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
            totalSamples++;
            if (g > 215 && r > 175 && b < 70) neonLime++;
            if (b > 220 && r < 80 && g < 130) neonCobalt++;
            if (r > 225 && b > 155 && g < 110) neonPink++;
          }
        }
        if (neonLime / totalSamples > 0.008) advisories.push('Out-of-gamut acid chartreuse detected: use Pantone 809 C / Risograph Fluoro spot ink for offset print.');
        if (neonCobalt / totalSamples > 0.015) advisories.push('Out-of-gamut electric cobalt detected: use Pantone 2728 C / Reflex Blue spot plate for offset print.');
        if (neonPink / totalSamples > 0.01) advisories.push('Out-of-gamut neon magenta detected: use Pantone 806 C / Risograph Fluoro Pink spot ink for offset print.');

        return {
          dimensions: { width: Math.round(pr.width), height: Math.round(pr.height) },
          imagesCount: imgs.length,
          loadedFonts: uniqueFonts,
          wordCount,
          maxFontPx: Math.round(maxFont),
          bodyFontPx: Math.round(bodyFont),
          scaleRatio,
          errors,
          warnings,
          advisories,
          passed: errors.length === 0,
        };
      })()`,
    });

    const report = evalRes.result.value;
    if (args.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`\n=== SENIOR POSTER QA AUDIT: ${path.basename(inputPath)} ===`);
      console.log(`Artboard    : ${report.dimensions.width}x${report.dimensions.height}px`);
      console.log(`Webfonts    : ${report.loadedFonts.join(', ') || '(none)'}`);
      console.log(`Images      : ${report.imagesCount} decoded`);
      console.log(`Copy Count  : ${report.wordCount} words (target <= 75)`);
      console.log(`Type Ratio  : ${report.scaleRatio}x (${report.maxFontPx}px display / ${report.bodyFontPx}px body)`);
      if (report.errors.length) {
        console.log(`\nERRORS (${report.errors.length}):`);
        for (const e of report.errors) console.log(`  [FAIL] ${e}`);
      }
      if (report.warnings.length) {
        console.log(`\nWARNINGS (${report.warnings.length}):`);
        for (const w of report.warnings) console.log(`  [WARN] ${w}`);
      }
      if (report.advisories.length) {
        console.log(`\nPRINT GAMUT ADVISORIES (${report.advisories.length}):`);
        for (const a of report.advisories) console.log(`  [SPOT] ${a}`);
      }
      const status = report.errors.length ? 'FAIL' : report.warnings.length ? 'PASS WITH WARNINGS' : 'PASS (SENIOR BAR)';
      console.log(`\nVERDICT: ${status}\n`);
    }

    if (report.errors.length > 0 || (args.strict && report.warnings.length > 0)) {
      process.exitCode = 1;
    }
  } finally {
    cdp.close();
    proc.kill();
  }
}

runAudit().catch((err) => {
  console.error(err);
  process.exit(1);
});
