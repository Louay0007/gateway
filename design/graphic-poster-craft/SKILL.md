---
name: graphic-poster-craft
description: Design and produce high-impact graphic posters with intentional design language, emotional resonance, strong visual hierarchy, expressive typography, and tactile surface craft. Use whenever the user asks to design, art-direct, code, or critique any graphic poster, event flyer, brand campaign visual, album poster, menu board, exhibition print, or promotional graphic series.
---

# Graphic Poster Craft

Create graphic posters that register in a single passing glance by uniting one clear message, deliberate emotional tone, disciplined visual hierarchy, culturally authentic typography, and tactile materiality.

## When to Use

- The user wants to design or code a graphic poster, flyer, promotional graphic, or poster series for a brand, event, product, or creative project.
- The user needs art direction on poster style, color emotion, typography pairing, or layout structure before building.
- The user wants to upgrade a flat, cluttered, or generic layout into a print-ready or social-ready poster with authentic craft.

## Core Philosophy

A poster is not a brochure, a webpage, or an AI collage. Its defining constraint is **speed and clarity of communication**: viewers decide whether to look in under one second. Distill the brief down to one dominant visual hook, one primary headline, and one clear action, keeping total readable copy under 50 to 75 words (excluding fine print).

Embrace **restraint (*Kanso*)** and **active negative space (*Ma* — 間)**: reserve 30–45% of the canvas as quiet breathing space. Great posters feel effortless because every non-essential decoration has been ruthlessly deleted.

## Zaino AI Override (official designer for this repo)

When the brief is Zaino (the normal case in the gateway repo), this section
**overrides** the generic guidance below on colour, type, logo, sizes, and
copy. Everything else in this skill (concept lock, hierarchy, audit, export)
applies unchanged. Start from
[resources/zaino-poster-template.html](./resources/zaino-poster-template.html),
not the generic template. Reference build:
[examples/zaino-launch-poster.html](./examples/zaino-launch-poster.html).

**Sources of truth, in order:**

1. `brand/` at the repo root (`../../brand/` from this folder): the canonical
   identity pack. `brand/02-color/colors.css`, `brand/04-guidelines/USAGE.md`
   and `MISUSE.md` win every conflict.
2. `assets/zaino-logo/` + `assets/zaino-brand/` in this skill: snapshots of
   that pack so a poster renders standalone. Re-sync after any brand change:
   `cp ../../brand/01-logo/svg/*.svg assets/zaino-logo/` and
   `cp ../../brand/02-color/colors.{css,json} ../../brand/04-guidelines/{USAGE,MISUSE}.md assets/zaino-brand/`
3. `marketing/facts.ts` at the repo root for every number a poster may print.

### Colour (one chromatic colour, two values)

| Token | Value | Role |
|---|---|---|
| Canvas (dark ground, default) | `#050507` | Poster ground on dark |
| Paper (light ground) | `#FFFFFF` | Poster ground on light |
| Ink | `#0A0A0A` | Text on light |
| Body on dark / Body on light | `#A1A1A1` / `#3F3F46` | Secondary copy |
| Accent on dark | `#A558FB` | Eyebrow, URL, one accent moment. 5.23:1 on canvas |
| Accent on light | `#4922E5` | Same roles on white. 7.94:1 on paper |
| Accent deep / glow | `#6D28D9` / `#4922E5` | Decorative fills and gradients only, never text |

The accent flips value by theme. `#A558FB` as text on white is 3.90:1 (fails
AA); `#4922E5` on black is 2.56:1 (fails). Using the wrong one is the most
common way to break this identity. Full token list:
[assets/zaino-brand/colors.css](./assets/zaino-brand/colors.css).

### Typography (Inter only)

- **Inter** carries every Zaino poster. Headlines 600 (poster display may use
  600–800, tracking `-0.035em`, `text-wrap: balance`), body 400, UI/CTA 500–600.
- Eyebrow: 600, uppercase, `+0.14em` tracking. This is the tagline lockup's voice.
- Monospace (`JetBrains Mono` / system mono) only for code, keys, and data
  strips. Never a headline, never a substitute display face.
- No Anton, Space Grotesk, Fraunces, serifs, or other display fonts on Zaino
  work, whatever [references/typography-and-font-selection.md](./references/typography-and-font-selection.md)
  suggests for other clients. Wordmark tracking is `-0.02em` and lives inside
  the SVG lockups; never re-set it.

### Logo (use the file, never redraw)

All assets in [assets/zaino-logo/](./assets/zaino-logo/), SVG preferred:

| Surface | File |
|---|---|
| Dark ground (default poster) | `zaino-lockup-horizontal-white.svg` |
| Light ground | `zaino-lockup-horizontal.svg` |
| One accent moment (max one per poster) | `zaino-lockup-horizontal-violet.svg` or `zaino-glyph-violet.svg` |
| Square-adjacent / cover | `zaino-lockup-stacked.svg` / `-stacked-white.svg` |
| Glyph alone (dark / light) | `zaino-glyph-white.svg` / `zaino-glyph-black.svg` (or `zaino-glyph.svg` = currentColor) |
| App icon / avatar | `zaino-app-icon.svg` (black squircle; on black grounds use the glyph alone) |
| One-colour print / stamp | `zaino-lockup-mono-black.svg` / `-mono-white.svg` |
| Email, image-blocked surfaces | `zaino-wordmark.svg` |

Rules that never bend (full list in
[assets/zaino-brand/MISUSE.md](./assets/zaino-brand/MISUSE.md)): clear space =
half the mark height on all sides; minimums glyph 16px, app icon 24px,
horizontal lockup 120px wide, stacked 96px, tagline lockup 220px, wordmark
88px; never retype the wordmark, retrace or straighten the brush Z, stretch,
rotate, outline, shadow, or gradient the mark; never put the white lockup on
a light ground (it vanishes). Legacy files `zaino-curved-z-white.png` and
`zaino-logo.png` in the portal tree are banned in new work.

### Sizes (Zaino channels)

| Size | Use |
|---|---|
| `1080x1350` (4:5) | Default. Instagram / Facebook / LinkedIn feed (same render as `marketing/templates/post-card.html`) |
| `1080x1440` (3:4) | Print and social poster |
| `1080x1080` (1:1) | Square feed |
| `1080x1920` (9:16) | Story / reel cover |
| `1200x630` | OG / link preview (see `brand/05-social/`) |
| `1920x1080` (16:9) | Banner / slide cover |

Set `--poster-w` / `--poster-h` on `#poster` and export at 2x. `--bleed` only
for physical pre-press.

### Copy and claims (facts gate)

- Product, in one line: Zaino AI, one API for every model, OpenAI- and
  Anthropic-compatible endpoints, one `zn-` key, one shared token pool,
  priced in dinars. Tagline: **One gateway. Every model.** Site
  `zaino-ai.com`, API `https://api.zaino-ai.com/v1`.
- Every price, prompt count, key count, and trial length must come from
  `marketing/facts.ts` (`ALLOWED_NUMBERS` is the whitelist; if a number is
  not in the set, it does not print). Model names on posters are the aliases
  `fast`, `smart`, `frontier`, `fable` only.
- Never name upstream vendor models, and never imply partnership with,
  endorsement by, or affiliation with the vendors whose wire formats Zaino
  speaks. Compatibility wording only.
- Poster discipline still applies: headline 2–6 words, total readable copy
  under 50–75 words, numbers in `tabular-nums`, zero em dashes in copy.

### Zaino workflow

```bash
# from this folder (Node 22+, local Chrome; zero npm install)
node scripts/audit-poster.mjs examples/zaino-launch-poster.html
node scripts/export-poster.mjs examples/zaino-launch-poster.html --out examples/previews/zaino-launch-poster.png
node scripts/export-campaign.mjs examples/zaino-launch-poster.html --out-dir out/zaino-campaign/
```

Audit must pass (contrast, collisions, word count, scale ratio) and the 20%
thumbnail must read at a glance before a poster ships. Output PNGs are
render artifacts: export previews into `examples/previews/`, campaign packs
into `out/` (gitignored).

## Steps

1. **Lock the Concept, Visual Metaphor, and Spatial Blueprint**

   Consult [references/art-direction-and-critique.md](./references/art-direction-and-critique.md) and extract four senior anchors before touching code:

   - **Core Message**: One idea stated in 2 to 6 words for the headline.
   - **Visual Hook / Metaphor**: One memorable graphic mechanism (material interruption, typographic photo-masking, scale inversion, chiaroscuro *Ma*, or kinetic 3D sculpture).
   - **Emotional Register**: The exact feeling the viewer should experience first (quiet culinary craft, architectural stillness, electric urgency, or precision engineering).
   - **Viewing Context**: Distance and format (`3:4` social/print at `1080x1440`, `9:16` story at `1080x1920`, `1:1` square, `16:9` banner, or `--bleed` pre-press 300 DPI sheet).

2. **Route to the Matching Domain Playbook & Style**

   Load the domain playbook that matches the brief (progressive disclosure — read only the one you need):

   - **K-Pop / Y2K Scrapbook / Punk Zine / Multi-Photo Collage:** [references/playbooks/kpop-zine-collage.md](./references/playbooks/kpop-zine-collage.md) + [references/collage-and-zine-fx.md](./references/collage-and-zine-fx.md) (prep multi-photo folders with `node scripts/prepare-collage.mjs <dir>`)
   - **Food, Beverage, Cafe, & Restaurant:** [references/playbooks/food-and-beverage.md](./references/playbooks/food-and-beverage.md)
   - **Commercial Ads, Hardware Launches, & Local Service Shops:** [references/playbooks/commercial-ads-and-product.md](./references/playbooks/commercial-ads-and-product.md)
   - **Music, Concerts, Club Nights, & Cinema:** [references/playbooks/music-events-and-cinema.md](./references/playbooks/music-events-and-cinema.md)
   - **Art Galleries, Museums, & Exhibitions:** [references/playbooks/culture-and-exhibitions.md](./references/playbooks/culture-and-exhibitions.md)

   Also consult [references/styles-and-emotion.md](./references/styles-and-emotion.md) and commit to one cohesive visual direction. Do not mix unrelated trends in the same composition.

3. **Build Visual Hierarchy, Modular Grid, and Active Negative Space**

   Consult [references/composition-and-print.md](./references/composition-and-print.md) and [references/techniques-and-layout.md](./references/techniques-and-layout.md) to pick one of the 8 proven composition archetypes and anchor elements to an explicit Swiss/editorial modular grid (prefer asymmetric balance, optical margin alignment, and flush-left alignment over centered clutter) across three distinct tiers:

   - **Primary Entry Point (60% visual weight)**: One dominant focal element—either a strong photograph, a sculptural oversized letterform, or (when no photo exists) a single clean 3D hero object.
   - **Secondary Context (25% visual weight)**: Supporting subtitle, date, venue, or price framed with clear spatial separation and generous negative space.
   - **Tertiary Details (15% visual weight)**: Fine print, hours, address, or handles anchored cleanly to grid margins.

4. **Select Culturally Authentic Typography, OKLCH Color, and Photo Grading**

   - **Mandatory Font Audit**: Consult [references/typography-and-font-selection.md](./references/typography-and-font-selection.md) before picking any font. Match the typeface's cultural and domain voice to the subject, lock to an `8px` baseline grid and modular scale, shape clean rags (`text-wrap: balance`, zero orphan words, zero em dashes `—`), and limit to **2 font families max**.
   - **Color Science & Multi-Photo Harmonization**: Consult [references/color-and-grading.md](./references/color-and-grading.md) for `oklch()` perceptual color balance (60-30-10), unified SVG `<feColorMatrix>` film-stock LUTs across multi-photo compositions, matte black lift, and CMYK spot-ink awareness.
   - Consult [references/code-recipes.md](./references/code-recipes.md) for curated palettes and tactile CSS/SVG recipes.

5. **Add Purposeful Materiality (Zero Decorative Filler, Zero Synthetic Images)**

   Counter flat digital sterility with **restraint**:

   - **Strictly No Synthetic Images**: Never generate AI/synthetic hero images. Every poster must use **either real user-provided photographs/assets** (analyzed via `scripts/analyze-reference.mjs` and optionally cut out with `rembg`) **or 100% pure procedural code** (editorial SVG, Canvas, or Three.js 3D PBR).
   - Consult [references/pipeline-architecture.md](./references/pipeline-architecture.md) to choose between **User Reference-Image Mode** (let a real photo breathe—never surround a real photo with gimmicky floating 3D rings or shards) and **Pure-Code Hero Mode** (editorial SVG or Three.js `RoomEnvironment` + `MeshPhysicalMaterial` when a sculptural 3D object is the sole hero).
   - Consult [references/textures-filters-lighting.md](./references/textures-filters-lighting.md) for ink-honest paper stocks, risograph overprint, SVG film grading (`<feColorMatrix>`), 3-layer realistic shadows, ambient light wrap, and chiaroscuro light pools.
   - Consult [references/blur-and-distortion-fx.md](./references/blur-and-distortion-fx.md) for directional motion blur, RGB chromatic aberration, liquify/heat-wave displacement, Pro-Mist highlight bloom, selective depth-of-field blur, fluted glass refraction, pixel-stretch smears, and glitch slices.
   - Consult [references/3d-typography-craft.md](./references/3d-typography-craft.md) whenever crafting 3D metallic, liquid-chrome, inflated Y2K, or glass display headlines (always use a high-contrast studio horizon reflection map and per-letter kinetic stagger—never bland uniform gray 3D text).
   - Start from [resources/poster-template.html](./resources/poster-template.html) for a clean 2.5D Depth Sandwich.
   - Use subtle, authentic materiality (fine paper/film grain, honest hairline rules, quiet tonal vignette) rather than noisy overlays.

6. **Run the Automated Senior QA Linter, 10-Point Jury Audit, and Production Export**

   Run the automated layout & contrast linter first, then export at 2× DPI + 20% thumbnail (plus optional `--bleed` pre-press sheet or multi-format campaign pack):

   - **Automated Pre-Flight Audit:** Run `node scripts/audit-poster.mjs poster.html` to verify decoded images, loaded webfonts, word count, display-to-body scale ratio (`>= 3.0×`), `tabular-nums`, zero em dashes, zero edge clipping, zero text collisions, rendered pixel WCAG contrast, and CMYK Pantone spot-ink advisories.
   - **2× Retina, Pre-Press & Campaign Export:** Run `node scripts/export-poster.mjs poster.html` (add `--bleed` for 3mm bleed, crop marks, registration bullseyes, and CMYK calibration swatches), or `node scripts/export-campaign.mjs poster.html` for a 4-format (`3:4`, `9:16`, `1:1`, `16:9`) campaign suite.
   - **10-Point Senior Jury Visual Review:** Visually inspect BOTH the 2× PNG and `.thumb.png` against the 10-point scorecard in [references/art-direction-and-critique.md](./references/art-direction-and-critique.md) (Concept, 1-Second Glanceability, Scale Contrast, Micro-Typography, Color Harmony, Photo Cohesion, Tactile Craft, Spatial Balance, Portrait Clarity, Print Hygiene). Any criterion under `8.5/10` triggers a focused polish pass.

7. **Continuous Self-Enhancement Loop**

   Whenever a visual audit or user critique reveals a craft flaw in a generated poster (for example: wrong font voice, over-bloomed portraits, colliding text/image zones, flat 3D reflections, or unnecessary clutter):

   - Fix the poster and re-verify the 2× PNG and 20% thumbnail.
   - Immediately distill the root cause into a durable rule inside the matching guide (`references/typography-and-font-selection.md`, `references/blur-and-distortion-fx.md`, `references/3d-typography-craft.md`, `references/playbooks/`, or `SKILL.md` Gotchas) so the skill continuously improves and never repeats the same mistake.

## Examples

Showcase reference implementations live in `examples/`:

- [01-filipino-food-menu.html](./examples/01-filipino-food-menu.html) — Filipino Culinary Risograph & Masking (Photo-Masked Display Type, BiRefNet 2.5D Dish Cutouts, Torn-Paper Split & Woven Paper Textures)
- [02-monolith-architecture-exhibition.html](./examples/02-monolith-architecture-exhibition.html) — Brutalist Architecture & Real Fluted Glass Refraction (BiRefNet 2.5D Interlock, Canvas Cylindrical Glass Lens + Prism Dispersion & Swiss Museum Grid)
- [03-pulse-live-tour.html](./examples/03-pulse-live-tour.html) — Zero-Image 3D Liquid-Chrome Electronic Tour (Three.js PBR Sculpture & 3D Typography, Canvas Slit-Scan Backdrop & Swiss Nightlife Grid)
- [04-m3-analog-camera-ad.html](./examples/04-m3-analog-camera-ad.html) — Swiss Industrial Hardware Launch Ad (BiRefNet Vintage Camera Cutout, 3-Layer Studio Grounding & Technical Blueprint Callouts)
- [zaino-launch-poster.html](./examples/zaino-launch-poster.html) — Official Zaino AI launch poster (dark canvas, Inter, horizontal-white lockup, accent flips by theme; built from `resources/zaino-poster-template.html`)

## Gotchas

- **Template Cloning (Same Skeleton, Different Colors)**: Unless the user explicitly asks for a matching billboarding series, NEVER reuse the previous poster's layout skeleton, element positions, or motif stack. Change the composition archetype, paper stock, typography voice, and framing devices so every poster feels genuinely original.
- **AI-Slop & SaaS-UI Tropes**: Never build posters that look like dark-mode web landing pages — ban glowing "live status dots" (`●`) beside locations/headers, clickable-looking web CTA buttons with arrow icons, SaaS `01 / 02 / 03` feature rows, corny `SYS.QA //` HUD pills, and vague AI hype slogans (*"Built to Dominate"*). Also never paste a lighting-mismatched or redundant product cutout on top of a photo that already shows that hardware. See the Anti-AI-Slop section in [references/art-direction-and-critique.md](./references/art-direction-and-critique.md).
- **Horror Vacui (Fear of Empty Space)**: Filling quiet margins with floating 3D rings, particles, dashed circles, tilted stickers, or filler shapes makes a poster look immediately amateur/AI-generated. Protect negative space fiercely.
- **Additive Clutter Creep (Prune Before Adding)**: Across multi-turn revisions, never keep piling new 3D props and micro-stickers on top of old ones. Cap 3D props at **1–2 directly story-relevant hero objects** (plus optional 3D headline) and prune lower-value shapes whenever you add a stronger focal element so the layout stays clean, breathable, and intentionally arranged.
- **Gimmicky 3D Over Photography**: Never slap procedural 3D shapes or glowing orbs behind a real photograph. Photography demands honest editorial restraint.
- **Wrong Font Voice**: Putting quirky indie-cafe serifs (`Fraunces`) or tech monospace (`IBM Plex Mono`) on cultural/culinary/luxury subjects ruins credibility instantly. Always check [references/typography-and-font-selection.md](./references/typography-and-font-selection.md).
- **Information Overload**: Cramming paragraphs, multiple competing offers, and extra badges destroys poster impact. Move long details to a link or QR code.
- **Equal-Weight Hierarchy**: Making the headline, subtitle, and details similar sizes gives the eye nowhere to land. Push scale ratios aggressively (3x to 6x between display and body).
- **Zaino Drift**: On Zaino work, generic playbook advice loses to the Zaino Override above: Inter only (no display serifs or novelty sans), exactly one violet and it flips value by ground (`#A558FB` on dark, `#4922E5` on light), logo files used as-is (never retyped or redrawn), and no number printed unless `marketing/facts.ts` whitelists it. The vendored lockups in `assets/zaino-logo/` are snapshots of `brand/`; if they disagree, `brand/` wins and the snapshot gets re-synced.
