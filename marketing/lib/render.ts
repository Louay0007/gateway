/**
 * Render — fills the card template and screenshots it at 1080×1350.
 *
 * WHY A REAL BROWSER AND NOT AN SVG-TO-PNG LIBRARY. The card has a gradient
 * glow, a variable-font weight range, and mixed text metrics; a browser is
 * the only renderer that gets all three exactly as the marketing site draws
 * them. The cost is a Chromium instance — capped and short-lived, because on a
 * box that also runs listmonk a leaked browser is the second-biggest consumer.
 *
 * ASSETS ARE VENDORED UNDER marketing/assets. The glyph is copied from the
 * repo's brand pack and committed, so the box (which holds no gateway code) can
 * render a card the product actually ships. Inter is not vendored: the box has
 * it installed system-wide (fonts-inter), and the template's font stack falls
 * through to it, so the card uses the same typeface the site does.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Draft } from "./draft.ts";
import { URL } from "../facts.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const TPL = resolve(HERE, "../templates/post-card.html");
const GLYPH = resolve(HERE, "../assets/logo/zaino-glyph-white-512.png");

export interface RenderInput {
  draft: Draft;
  eyebrow: string;
  outFile: string;
}

export async function renderCard(input: RenderInput): Promise<string> {
  const dir = dirname(input.outFile);
  mkdirSync(dir, { recursive: true });
  mkdirSync(resolve(dir, "logo"), { recursive: true });

  if (!existsSync(GLYPH)) {
    throw new Error(`brand glyph missing: ${GLYPH}`);
  }
  copyFileSync(GLYPH, resolve(dir, "logo/zaino-glyph-white.png"));

  const html = fill(readFileSync(TPL, "utf8"), input);
  const tmp = resolve(dir, "card.html");
  writeFileSync(tmp, html, "utf8");

  const browser = await chromium.launch({
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1350 },
      deviceScaleFactor: 1,
    });
    await page.goto(`file://${tmp}`, { waitUntil: "networkidle" });

    // Fit the hook: measure, and step down through the shrink tiers until it
    // fits in four lines above the body without pushing the card over 1350px.
    await page.evaluate(() => {
      const hook = document.getElementById("hook");
      if (!hook) return;
      const limit = 4;
      const lh = parseFloat(getComputedStyle(hook).lineHeight);
      for (const cls of ["", "s2", "s3"]) {
        if (cls) hook.classList.add(cls);
        const lines = Math.round(hook.getBoundingClientRect().height / lh);
        if (lines <= limit) return;
      }
    });

    await page.screenshot({ path: input.outFile, type: "png" });
    return input.outFile;
  } finally {
    await browser.close();
  }
}

function fill(template: string, input: RenderInput): string {
  const d = input.draft;
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const map: Record<string, string> = {
    EYEBROW: esc(input.eyebrow),
    HOOK: esc(d.hook),
    BODY: esc(d.what),
    BULLET_1: esc(d.how[0] ?? ""),
    BULLET_2: esc(d.how[1] ?? ""),
    BULLET_3: esc(d.how[2] ?? ""),
    CTA: esc(d.cta),
    URL: esc(URL),
  };

  return template.replace(/\{\{([A-Z_0-9]+)\}\}/g, (_, key: string) => map[key] ?? "");
}
