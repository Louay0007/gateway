# Étude — POST 2 · « Le mur des cartes refusées »

Carousel 5 slides · IG + FB · Thu 24 Dec 2026 · 1080×1350 (4:5)

## 1. Concept

**One idea:** every refused card is a receipt someone can pin to a wall. The
carousel is that wall: real thermal-style receipts, slightly askew, each
stamped `CARTE REFUSÉE`, until slide 4 flips the stamp to violet `PAYÉ EN
DINARS` and slide 5 lands the free tier.

**Emotional register:** recognition, not outrage. The reader should feel "my
bank did this to me last Tuesday", then see the way out in the same swipe.

**Single violet per slide (`#4922E5`, 7.94:1 on paper):** the one stamp (slides
1–4) or the numeral `30` (slide 5). Everything else is ink on paper.

## 2. Composition

- **Archetype:** archival specimen wall / Swiss asymmetric grid. Left margin
  80 px on every element, header rule y=168, footer rule y=1206, footer line y=1230.
- **Series chrome identical on all five:** `ZAINO · REÇU N° 024` top-left,
  `12.2026 · 0x/05` top-right, `zaino-ai.com · 3 jours sans carte` bottom-left,
  brush-Z glyph 28 px bottom-right (from `zaino-glyph-black.svg`).
- **Receipts:** white `#FFFFFF` cards on `#FAF9FB`, 1 px ink border, mono
  rows, dashed rules, 4-step soft paper shadow and translucent tape strips.
  They tilt between −3° and +4° so they read pinned, not aligned.
- **Stamps:** outline only (`border: 3px solid`, transparent fill), rotated
  3–5°, uppercase Inter 900. Never red, never filled — the violet is the only
  colour and it is used once.

## 3. Slide map

| Slide | Headline | Violet element | Action |
|---|---|---|---|
| 01/05 | **Grand logo Zaino AI (label horizontal noir, 860 px) + « Un reçu pour chaque refus. »** | stamp `Carte refusée` on hero receipt | cover / hook |
| 02/05 | **Paiement refusé.** | stamp `Carte refusée` on the big receipt | name the pain |
| 03/05 | **Solde insuffisant.** | stamp `Carte refusée` on the left receipt | deepen the pain |
| 04/05 | **Ici, on ne demande pas ta carte.** | stamp `Payé en dinars` on the dinars receipt | turn |
| 05/05 | **30 messages par jour, sans carte.** | numeral `30` | CTA |

## 4. Facts used (all from `marketing/facts.ts` / `ALLOWED_NUMBERS`)

`3` (trial days) · `30` (free chat messages/day) · `40` (Pro, DT) · `500`
(Pro prompts) · `5` (Pro keys) · `24` (receipt serial, a receipt index, not a
price). Aliases only: `FAST · SMART · FRONTIER`. Payment: virement ou cash,
activé par l'équipe. No vendor names, no partnership words, no superlatives,
no discounts, no em dashes.

## 5. QA results

Audit (`scripts/audit-poster.mjs`), all five slides: **PASS (SENIOR BAR)**
- Artboard 1080×1350 · webfonts Inter + JetBrains Mono loaded · 1 image decoded
- Copy count: 53 / 53 / 56 / 63 / 55 words (ceiling 85, ideal ≤ 75)
- Type ratio: 4.25× / 9.5× / 6.48× / 6.5× / 5.14× (min 3×)
- Zero text collisions, zero clipping, zero low-render contrast
- No print-gamut advisories

Export (`scripts/export-poster.mjs --scale 2`): 2160×2700 PNG + 20% thumbnail
per slide in `design/out/`.

## 6. Files

- `design/graphic-poster-craft/examples/zaino-cartes.css` — shared system
- `design/graphic-poster-craft/examples/zaino-cartes-01.html` … `-05.html`
- `design/out/zaino-cartes-01.png` … `-05.png` (+ `.thumb.png`)
- `design/out/zaino-cartes-caption.txt` — FR + EN captions and alt text

## 7. Jury note

Text fixes: receipt labels trimmed to fit (no overflow), stamps flow inside their cards, mini receipts moved clear of the hero cards, slide 03's two receipts separated.

Strongest slide: 04 (the flip from refused to paid in dinars is the whole
argument in one image). Weakest: 02 (clean, but it only names the pain the
carousel already named on slide 01 — kept because it sets up 03). If one slide
had to be cut, cut 02.
