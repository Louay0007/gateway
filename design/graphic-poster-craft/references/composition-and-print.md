# Composition Archetypes, Grid Systems, and Print Specs

Structural blueprints and print engineering rules that turn good ideas into timeless, press-ready graphic posters.

---

## 1. Eight Proven Poster Composition Archetypes

Pick **one** clear structural archetype before writing code:

1. **Japanese *Ma* + Tategaki (Editorial Restraint)**
   - Generous quiet void (35–45%), asymmetric hero photo or symbol, flush-left Latin title top-left, vertical Japanese *tategaki* column anchored to the right margin, thin 1px footer hairline.
   - *Best for:* Culinary, tea, architecture, ceramics, cultural exhibitions.
2. **Swiss Asymmetric Modular Grid (Müller-Brockmann)**
   - Strict 6- or 12-column invisible grid, flush-left ragged-right type blocks, aggressive scale jumps, stark photography cropped to grid cells.
   - *Best for:* Museums, concerts, tech conferences, architectural talks.
3. **Full-Bleed Editorial Photo + Quiet Quadrant**
   - Edge-to-edge photograph with 35%+ clean negative space (sky, shadow, matte wall) holding crisp, unboxed typography.
   - *Best for:* Cinema, fashion, travel, music releases.
4. **Split-Panel Diptych (50/50 or 65/35)**
   - Canvas split sharply along a vertical or horizontal axis: one pure typographic field, one pure photographic or graphic field.
   - *Best for:* Brand launches, album covers, gallery openings.
5. **Monumental Cropped Type (Sculptural Letterform)**
   - Oversized display word or single glyph cropped boldly at the canvas edges; tiny utility copy anchored to a corner.
   - *Best for:* Identity launches, book talks, typography festivals.
6. **2.5D Depth Sandwich (Tucked Backdrop Type)**
   - Giant display type (`z-index: 2`) partially occluded by an isolated hero subject (`z-index: 4`) while keeping every letter effortlessly readable.
   - *Best for:* Concerts, streetwear, product drops, esports.
7. **Poster-in-Poster Gallery Frame**
   - Wide uniform matte paper border (`72px–110px`) framing an inner photographic plate with understated museum caption beneath.
   - *Best for:* Fine art, photography shows, luxury hospitality.
8. **Archival Specimen Grid**
   - Structured 3×3 or 4×4 catalog grid of curated objects, icons, or type specimens with tabular serial numbers.
   - *Best for:* Merch drops, collectible releases, festival lineups.

---

## 2. Color Weight (60-30-10) & Tinted Neutrals

- **60% Dominant Ground:** Quiet, ink-honest paper or matte dark stock (`#F5F1E8`, `#0D0C0B`, `#EAECE8`).
- **30% Structural Ink & Hero:** Primary typography and focal subject tones.
- **10% Signal Accent:** One disciplined punctuation color (vermilion, cobalt, signal orange, warm gold) reserved for the focal point or key metadata—never sprayed across every corner.
- **Tinted Neutrals Rule:** Avoid sterile `#000000` and `#FFFFFF`. Warm posters use espresso/charcoal blacks (`#14110F`) and ivory whites (`#F4EFE6`); cool architectural posters use slate blacks (`#0E1116`) and frost whites (`#F7F9FC`).

---

## 3. Optical Margin Alignment

Mathematical alignment often *looks* misaligned at display scale (`96px+`):
- **Optical Overhang:** Shift display lines starting with round (`O`, `C`, `G`, `Q`) or pointed (`A`, `V`, `W`, `T`) letters `0.03em–0.05em` to the left (`margin-left: -0.04em`) so their visual stem aligns flush with straight stems (`H`, `I`, `M`, `K`).
- **Hanging Punctuation:** Enable `hanging-punctuation: first last;` so quotation marks and leading hyphens sit outside the flush-left gridline.

---

## 4. Print-Ready Bleed, Safe Margins & Campaign Adaptation

### Print Production Dimensions (300 DPI)
- **A3 Print:** `3508 × 4961 px` (add **36 px / 3 mm bleed** on all 4 edges for full-bleed backgrounds; keep all text at least **120 px / 10 mm** inside the trim edge).
- **3:4 Social / Poster Print:** `1080 × 1440 px` artboard exported at `deviceScaleFactor: 2` (`2160 × 2880 px`). Keep safe margins at `64px–80px`.

### Multi-Format Campaign Adaptation Rules
When adapting one hero poster across a campaign, **lock typography voices, colorway, and brand mark**, and adapt only the grid proportion:
- **`3:4` Poster (`1080×1440`) → `9:16` Story (`1080×1920`):** Expand vertical negative space (*Ma*) and keep critical text inside the central `1080×1420` safe zone (avoiding top/bottom UI overlays).
- **`3:4` Poster → `1:1` Square (`1080×1080`):** Tighten vertical spacing and move secondary metadata into a compact 2-column footer.
- **`3:4` Poster → `16:9` Banner (`1920×1080`):** Switch to a **Split-Panel Diptych** (hero subject on one half, flush-left typographic lockup on the other).
