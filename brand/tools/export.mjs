#!/usr/bin/env node
/**
 * Rasterise every identity SVG and build the favicon + OG sets.
 *
 *   node brand/tools/export.mjs
 *
 * Run after `python3 brand/tools/build.py`. Uses sharp, which is already a
 * portal dependency, so this adds nothing to the tree.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = dirname(fileURLToPath(import.meta.url));
const BRAND = resolve(HERE, "..");
const REPO = resolve(BRAND, "..");
const require = createRequire(join(REPO, "portal/package.json"));
const sharp = require("sharp");

const INK = "#0A0A0B";
const PAPER = "#FFFFFF";

const out = (rel) => {
  const p = join(BRAND, rel);
  mkdirSync(dirname(p), { recursive: true });
  return p;
};

/** SVG -> PNG at an exact pixel size, with a background where needed. */
async function png(svgRel, relOut, size, { width, height, background } = {}) {
  const src = join(BRAND, svgRel);
  const w = width ?? size;
  const h = height ?? size;
  let img = sharp(src, { density: 384 });
  if (background) img = img.flatten({ background });
  await img.resize(w, h, { fit: "contain", background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toFile(out(relOut));
}

const log = [];
async function run(label, fn) {
  await fn();
  log.push(label);
}

await run("logo pngs", async () => {
  // Marks — transparent, at the sizes UI work actually needs.
  for (const size of [256, 512, 1024]) {
    await png("01-logo/svg/zaino-glyph.svg", `01-logo/png/zaino-glyph-${size}.png`, size);
    await png("01-logo/svg/zaino-glyph-white.svg", `01-logo/png/zaino-glyph-white-${size}.png`, size);
  }

  // App icons — the squircle ground is part of the asset.
  for (const size of [256, 512, 1024]) {
    await png("01-logo/svg/zaino-app-icon.svg", `01-logo/png/zaino-app-icon-${size}.png`, size);
  }

  // Lockups — 2x/3x of the sizes they ship at.
  for (const [name, widths] of Object.entries({
    "zaino-lockup-horizontal": [960, 1920],
    "zaino-lockup-horizontal-white": [960, 1920],
    "zaino-lockup-horizontal-violet": [960, 1920],
    "zaino-lockup-stacked": [640, 1280],
    "zaino-lockup-stacked-white": [640, 1280],
    "zaino-lockup-tagline": [960, 1920],
    "zaino-lockup-mono-black": [960, 1920],
    "zaino-lockup-mono-white": [960, 1920],
    "zaino-wordmark": [960],
    "zaino-wordmark-white": [960],
  })) {
    for (const width of widths) {
      await png(
        `01-logo/svg/${name}.svg`,
        `01-logo/png/${name}-${width}.png`,
        width,
        { width, background: name.includes("white") || name.includes("mono-white") ? { r: 5, g: 5, b: 7, alpha: 1 } : undefined },
      );
    }
  }
});

await run("favicons", async () => {
  // Classic favicon sizes, from the app icon so the browser tab reads as the
  // product. 16/32 are the ones that actually get used.
  const sizes = [16, 32, 48, 64, 96, 128, 180, 192, 256, 512];
  for (const s of sizes) {
    await png("01-logo/svg/zaino-app-icon.svg", `01-logo/favicon/favicon-${s}.png`, s);
  }
  // Maskable PWA icon needs extra padding inside the safe zone.
  const maskable = await sharp(join(BRAND, "01-logo/svg/zaino-app-icon.svg"), { density: 384 })
    .resize(512, 512).png().toBuffer();
  const padded = await sharp({ create: { width: 512, height: 512, channels: 4, background: INK } })
    .composite([{ input: await sharp(maskable).resize(410, 410).toBuffer(), gravity: "center" }])
    .png().toFile(out("01-logo/favicon/maskable-512.png"));
  // favicon.ico via a multi-size PNG-in-ICO container (browsers accept PNG payloads).
  await buildIco(out("01-logo/favicon/favicon.ico"), [16, 32, 48]);
});

/** Minimal ICO writer: PNG payloads, which every current browser accepts. */
async function buildIco(dest, sizes) {
  const pngs = [];
  for (const s of sizes) {
    pngs.push({ size: s, buf: await sharp(join(BRAND, "01-logo/svg/zaino-app-icon.svg"), { density: 384 }).resize(s, s).png().toBuffer() });
  }
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(pngs.length, 4);

  const entries = Buffer.alloc(16 * pngs.length);
  let offset = 6 + entries.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 16 * i;
    entries.writeUInt8(size >= 256 ? 0 : size, e + 0);
    entries.writeUInt8(size >= 256 ? 0 : size, e + 1);
    entries.writeUInt8(0, e + 2); // palette
    entries.writeUInt8(0, e + 3); // reserved
    entries.writeUInt16LE(1, e + 4); // planes
    entries.writeUInt16LE(32, e + 6); // bpp
    entries.writeUInt32LE(buf.length, e + 8);
    entries.writeUInt32LE(offset, e + 12);
    offset += buf.length;
  });
  writeFileSync(dest, Buffer.concat([header, entries, ...pngs.map((p) => p.buf)]));
}

await run("social", async () => {
  for (const name of ["zaino-avatar-dark", "zaino-avatar-violet", "zaino-avatar-light"]) {
    for (const size of [400, 1024]) {
      await png(`05-social/svg/${name}.svg`, `05-social/png/${name}-${size}.png`, size);
    }
  }
});

await run("documents", async () => {
  for (const [svgRel, relOut, width] of [
    ["02-color/colour-sheet.svg", "02-color/colour-sheet.png", 1400],
    ["03-typography/type-sheet.svg", "03-typography/type-sheet.png", 1400],
    ["04-guidelines/cheatsheet.svg", "04-guidelines/cheatsheet.png", 1600],
  ]) {
    const meta = await sharp(join(BRAND, svgRel), { density: 192 }).metadata();
    await sharp(join(BRAND, svgRel), { density: 192 })
      .resize({ width })
      .flatten({ background: PAPER })
      .png({ compressionLevel: 9 })
      .toFile(out(relOut));
  }
});

await run("og image", async () => {
  // 1200x630 link preview: mark left, wordmark right, on brand black.
  const lockup = await sharp(join(BRAND, "01-logo/svg/zaino-lockup-horizontal-white.svg"), { density: 384 })
    .resize({ width: 900 }).png().toBuffer();
  const meta = await sharp(lockup).metadata();
  await sharp({ create: { width: 1200, height: 630, channels: 4, background: "#050507" } })
    .composite([{ input: lockup, left: Math.round((1200 - meta.width) / 2), top: Math.round((630 - meta.height) / 2) }])
    .png().toFile(out("05-social/og-image-1200x630.png"));

  const lockupLight = await sharp(join(BRAND, "01-logo/svg/zaino-lockup-horizontal.svg"), { density: 384 })
    .resize({ width: 900 }).png().toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 4, background: PAPER } })
    .composite([{ input: lockupLight, left: Math.round((1200 - meta.width) / 2), top: Math.round((630 - meta.height) / 2) }])
    .png().toFile(out("05-social/og-image-1200x630-light.png"));
});

// ── Manifest ─────────────────────────────────────────────────────────────
// A machine-readable index so another tool can pick assets without guessing.
await (async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = join(dir, e.name);
      if (e.isDirectory()) return walk(full);
      if (!/\.(svg|png|ico|css|json|md)$/i.test(e.name)) return [];
      return [{ file: full.replace(BRAND + "/", ""), bytes: statSync(full).size }];
    });
  const svgs = walk(join(BRAND, "01-logo/svg")).filter((f) => f.file.endsWith(".svg"));
  const manifest = {
    name: "Zaino AI",
    version: "1.0.0",
    generated: new Date().toISOString().slice(0, 10),
    generatedBy: ["brand/tools/build.py", "brand/tools/export.mjs"],
    source: {
      mark: "portal/public/logo/zaino-icon.svg",
      tokens: "portal/app/globals.css",
      wordmarkFont: "Inter SemiBold (SIL OFL), outlined to paths",
    },
    brand: {
      tagline: "One gateway. Every model.",
      ink: "#0A0A0A",
      paper: "#FFFFFF",
      canvas: "#050507",
      accentOnLight: "#4922E5",
      accentOnDark: "#A558FB",
      accentRule: "#A558FB fails AA (3.90:1) as text on white — decorative only",
    },
    geometry: {
      glyphInkBounds: { x: 309.86, y: 321.41, w: 1301.8, h: 1317.5 },
      masterGrid: 1920,
      appIconGlyphScale: 0.62,
      lockupMarkToCapRatio: 1.74,
      lockupGapRatio: 0.26,
      lockupPaddingRatio: 0.16,
      squircleCornerRadius: 390,
    },
    clearSpace: "half the mark height on all sides",
    minimumWidths: {
      "zaino-app-icon": 24,
      "zaino-glyph": 16,
      "zaino-lockup-horizontal": 120,
      "zaino-lockup-stacked": 96,
      "zaino-lockup-tagline": 220,
      "zaino-wordmark": 88,
    },
    assets: svgs.map((s) => s.file),
  };
  writeFileSync(out("manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
})();

console.log("exported:", log.join(", "));
