# Zaino AI — brand identity

Complete, reproducible identity pack for **Zaino AI**: the mark, every lockup,
the colour system, the type system, and the rules for using them.

- **Product** — Zaino AI, a self-hosted LLM gateway and the SaaS around it.
  One API for every model: OpenAI- and Anthropic-compatible endpoints, one
  `zn-` key, one shared token pool, priced in dinars. `zaino-ai.com`
- **Tagline** — *One gateway. Every model.*
- **Status** — v1.0, derived from the shipping product on 2026-11-28.

Nothing here was designed in isolation. Every asset is generated from the
mark the product ships (`portal/public/logo/zaino-icon.svg`) and every colour
is transcribed from `portal/app/globals.css`, so the pack cannot drift from
the app. Regenerate with two commands:

```bash
python3 brand/tools/build.py     # SVGs: marks, lockups, avatars, specimens
node    brand/tools/export.mjs   # PNGs, .ico, favicons, OG images
```

## What's in here

| Folder | Contents |
|---|---|
| `01-logo/svg` | The mark, app icons, all lockups, wordmark — the editable set |
| `01-logo/png` | Raster exports of every lockup at 1×/2×, transparent |
| `01-logo/favicon` | `favicon.ico` + 16–512 PNGs + maskable PWA icon |
| `02-color` | `colors.css`, `colors.json` (W3C tokens), `colour-sheet.svg` |
| `03-typography` | `type-sheet.svg` — the scale in use |
| `04-guidelines` | Clear space, misuse, and the rules |
| `05-social` | Avatars and 1200×630 link previews |
| `tools` | The generators that produce all of the above |

## The mark

A single-glyph brush-script **Z** — white on a black squircle in the app icon,
and alone everywhere else. Its curves are the whole personality of the brand:
a hand-drawn, slightly bouncy stroke rather than a geometric monogram. Do not
straighten it, outline it in a second colour, or re-draw it from a font.

| File | Use |
|---|---|
| `zaino-glyph.svg` | Default. `currentColor` — inherits text colour |
| `zaino-glyph-black.svg` | Fixed black, for light surfaces and print |
| `zaino-glyph-white.svg` | Fixed white, for dark surfaces |
| `zaino-glyph-violet.svg` | Accent-coloured, for a single accent moment |
| `zaino-app-icon.svg` | The shipping app icon: squircle + glyph at 62% |
| `zaino-app-icon-light.svg` | Inverted icon for light UI and docs |
| `zaino-app-icon-violet.svg` | Accent icon for launches and social |

The glyph is cropped to its own ink bounds (1302×1318 at the 1920 master
grid), so a standalone mark carries no dead space. The app icon keeps the
full square so platform masking works.

## The wordmark

“Zaino” in **Inter SemiBold**, with “AI” in the muted grey — the product's own
`Logo` component does exactly this, and the pack keeps it. All wordmarks here
are **outlined to vectors**: no font is required to render them, and they
cannot reflow, kern differently, or fall back to a system face.

Letter-spacing is `-0.02em` (the component's `tracking-[-0.02em]`).

## Lockups

Four arrangements, each in the directions you actually need:

| Lockup | Use |
|---|---|
| `zaino-lockup-horizontal` | The default. Website nav, deck title, email signature |
| `zaino-lockup-horizontal-white` | Reversed for black grounds |
| `zaino-lockup-horizontal-violet` | One accent moment — launch, campaign |
| `zaino-lockup-stacked` | Square-adjacent spaces, merch, print covers |
| `zaino-lockup-tagline` | Marketing hero, where the promise belongs next to the name |
| `zaino-lockup-mono-{black,white}` | One-colour: engraving, embroidery, stamps |

Inside a lockup the glyph sits at **1.74× the wordmark's cap height** — the
ratio the product's `Logo` uses at 20px/16px. The gap between mark and word
is 0.26× the mark height, the outer padding 0.16×. These are generated, not
eyeballed, so every lockup is optically identical.

## Colour

Near-black and white do the work; exactly one chromatic colour exists. See
`02-color/colour-sheet.svg` and the tokens in `02-color/colors.css`.

| Token | Hex | Role |
|---|---|---|
| Ink | `#0A0A0A` | Text on light |
| Paper | `#FFFFFF` | Ground on light |
| Canvas | `#050507` | The black ground: footer, OG, app chrome |
| Accent | `#4922E5` | The one colour. Links, primary buttons, accent type |
| Accent glow | `#A558FB` | Decorative fills only — **never text on white** |

The accent **flips value by theme**, and that is deliberate: `#4922E5` is
7.94:1 on white but 2.56:1 on black; `#A558FB` is 5.23:1 on black but only
3.90:1 on white. So light surfaces take the deep violet and dark surfaces take
the bright one. Using the wrong one is the single most common way to break
this identity — see `04-guidelines/MISUSE.md`.

## Typography

**Inter** — self-hosted via `next/font`, SIL OFL. Apple's SF Pro is the
intended look but its licence forbids embedding, so Inter (metrically close,
designed for screens) is the substitute. Fallback stack starts at
`-apple-system`. Monospace: the system stack (`ui-monospace`, `SF Mono`, Menlo).

Weights in use: 400 body, 500 UI, 600 wordmark and headings. See
`03-typography/type-sheet.svg`.

## Using it

| Surface | Asset |
|---|---|
| Website nav, favicon | `zaino-lockup-horizontal`, `favicon.ico` |
| App icon / PWA | `zaino-app-icon.svg`, `maskable-512.png` |
| Link previews | `05-social/og-image-1200x630.png` |
| X / GitHub / Slack avatar | `05-social/svg/zaino-avatar-*.svg` |
| Dark footer | `zaino-lockup-horizontal-white` |
| Print, single colour | `zaino-lockup-mono-black` |
| Email signature | `zaino-wordmark` (no mark — survives image blocking) |

Read `04-guidelines/` before shipping anything new: it covers clear space,
minimum sizes, and the failure modes that are easy to miss.

## Posters and campaign visuals

The official poster designer lives in [`design/`](../design/) (vendored
`graphic-poster-craft` skill with a binding Zaino override in its `SKILL.md`,
Zaino starter template, audit/export scripts). It consumes this pack's
lockups and colour tokens directly — `design/graphic-poster-craft/assets/`
holds snapshots for standalone renders, and this folder remains the source
of truth when the two disagree. Start at `design/README.md`.

## Verification

The pack is self-consistent by construction, and checked:

- All 24 SVGs parse and carry a `viewBox`; no asset is raster-only.
- Re-running both generators in a clean directory reproduces every SVG
  byte-for-byte.
- `favicon.ico` carries 16, 32 and 48 px entries.
- `manifest.json` lists every SVG and points at its source file, so a tool can
  pick assets without reading this page.

## Known gaps

- The product still ships legacy files (`portal/public/logo/zaino-curved-z-white.png`,
  `portal/public/images/zaino-logo.png`). They are white-on-transparent and are
  the cause of the "invisible logo on light" bug described in `MISUSE.md`.
  This pack supersedes them; nothing here deletes them.
- There is no horizontal *dark-background* app icon: the squircle is black by
  design, and the reversed glyph is the correct answer on dark panels.
- No trademark or legal page is included; this is the visual system only.
