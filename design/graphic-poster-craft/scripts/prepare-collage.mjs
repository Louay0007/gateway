#!/usr/bin/env node
/**
 * Multi-Photo Collage Pipeline Preprocessor (Zero External NPM Dependencies)
 *
 * Takes a folder of real user photos, runs local `rembg` (BiRefNet) on the hero
 * photo to produce a clean transparent cutout, extracts a WCAG-verified palette
 * via analyze-reference.mjs, and writes `collage-manifest.json`.
 *
 * Usage:
 *   node scripts/prepare-collage.mjs <photos-dir> [--hero filename.jpg] [--out-dir ./prepared] [--mode auto|dark|light]
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function parseArgs(argv) {
  const args = { dir: null, hero: null, outDir: null, mode: 'auto' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--hero') args.hero = argv[++i];
    else if (a === '--out-dir' || a === '-o') args.outDir = argv[++i];
    else if (a === '--mode') args.mode = argv[++i];
    else if (!a.startsWith('-') && !args.dir) args.dir = a;
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.dir) {
    console.error('Usage: node prepare-collage.mjs <photos-dir> [--hero filename.jpg] [--out-dir ./prepared] [--mode auto|dark|light]');
    process.exit(1);
  }

  const inputDir = path.resolve(args.dir);
  if (!fs.existsSync(inputDir) || !fs.statSync(inputDir).isDirectory()) {
    console.error(`Directory not found: ${inputDir}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(inputDir)
    .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()) && !f.endsWith('.cutout.png'))
    .sort();

  if (files.length === 0) {
    console.error(`No .jpg/.png/.webp images found in ${inputDir}`);
    process.exit(1);
  }

  const heroFile = args.hero ? files.find((f) => f === args.hero) : files[0];
  if (!heroFile) {
    console.error(`Hero image "${args.hero}" not found in ${inputDir}`);
    process.exit(1);
  }

  const outDir = args.outDir ? path.resolve(args.outDir) : path.join(inputDir, 'prepared');
  fs.mkdirSync(outDir, { recursive: true });

  const heroPath = path.join(inputDir, heroFile);
  const cutoutPath = path.join(outDir, `${path.basename(heroFile, path.extname(heroFile))}.cutout.png`);

  // 1. Extract palette from hero photo via analyze-reference.mjs
  const analyzerScript = path.join(__dirname, 'analyze-reference.mjs');
  const analyzeRun = spawnSync(
    process.execPath,
    [analyzerScript, heroPath, '--mode', args.mode, '--json'],
    { encoding: 'utf8' }
  );

  let paletteInfo = null;
  if (analyzeRun.status === 0) {
    try {
      paletteInfo = JSON.parse(analyzeRun.stdout.trim());
    } catch {
      console.warn('Warning: could not parse analyze-reference output.');
    }
  } else {
    console.warn(`Warning: palette extraction failed: ${analyzeRun.stderr}`);
  }

  // 2. Attempt local BiRefNet cutout via `rembg` CLI
  let cutoutCreated = false;
  const rembgRun = spawnSync('rembg', ['i', '-m', 'birefnet-general', heroPath, cutoutPath], {
    stdio: 'inherit',
  });
  if (rembgRun.status === 0 && fs.existsSync(cutoutPath)) {
    cutoutCreated = true;
  } else {
    console.warn(
      'Note: `rembg` CLI not found. Install with `pip install "rembg[cli]"` for automatic hero cutouts, or use scissor-cut CSS clip-path polygons.'
    );
  }

  const insets = files
    .filter((f) => f !== heroFile)
    .map((f, idx) => ({
      slot: `inset-${idx + 1}`,
      file: f,
      path: path.join(inputDir, f),
    }));

  const manifest = {
    sourceDir: inputDir,
    hero: {
      file: heroFile,
      originalPath: heroPath,
      cutoutPath: cutoutCreated ? cutoutPath : null,
    },
    insets,
    palette: paletteInfo?.palette || null,
    contrast: paletteInfo?.contrast || null,
    mode: paletteInfo?.mode || args.mode,
  };

  const manifestPath = path.join(outDir, 'collage-manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`\nPrepared collage manifest -> ${manifestPath}`);
  console.log(`Hero: ${heroFile} (cutout: ${cutoutCreated ? 'ready' : 'not generated — use rembg or clip-path'})`);
  console.log(`Secondary inset photos: ${insets.length}`);
}

main();
