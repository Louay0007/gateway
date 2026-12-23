# Playbook: K-Pop, Y2K Scrapbook, and Punk Zine Collage Posters

Use this playbook when building **multi-photo fan-art, album zines, Y2K cyber-kawaii scrapbooks, or punk/streetwear collage posters** from real user-supplied photos (zero synthetic images).

---

## 1. Input Preparation (Real Photos Only)

1. Run `node scripts/prepare-collage.mjs <photos-dir> --hero <main-photo.jpg>` to generate:
   - A clean BiRefNet transparent hero cutout (via local `rembg`), or fall back to an angular scissor-cut `clip-path: polygon(...)`.
   - `collage-manifest.json` with all secondary inset photos and a WCAG-verified palette.
2. Grade **all** photos (hero + insets) with the same CSS/SVG color curve so photos from different shoots feel printed in the same zine.

---

## 2. Four Proven Sub-Styles (Rotate — Never Clone Previous Layouts)

Unless the user explicitly requests a matching series, **never reuse the same collage skeleton twice in a row**. Rotate between genuinely distinct structural languages:

- **Y2K Cyber-Kawaii / Album Scrapbook:** Pastel cyan/pink/chrome on halftone-dotted dark backdrop, 1 dominant portrait cutout + 4–6 white-bordered Polaroid/square insets, chunky multi-stroke bubble/chrome title (`paint-order: stroke fill`), tracklist & fake ID card micro-widgets.
- **Dreamy Analog Scrapbook:** Full-bleed moody landscape or grain-heavy photo ground, angular scissor-cut polygon hero with `2px` white paper edge, weaving SVG red string + letter beads, postage-stamp & ransom-cut label boxes.
- **Streetwear / Xerox Photocopy Zine:** Procedural Canvas distressed charcoal grunge backdrop, angular white-bordered polygon hero cutout, signal-yellow bottom band, stretched display headline, ransom-note cut-out letter tiles, and SVG barcode.
- **Punk-Rock / Halftone Star Collage:** Tiled full-bleed repeating backdrop type (`Anton`) OR torn black-and-white Xerox paper, oversized 45° halftone starburst, secondary close-ups clipped inside 5-point stars (`<clipPath>` + bold crimson or torn-paper border), stacked lyric strip boxes.

---

## 3. Layering & Typography Rules

- **Controlled Maximalism:** Unlike minimalist posters, zines thrive on density—**anchor the chaos** by keeping **1 dominant hero portrait (50–60% scale)** unobstructed in the center while orbiting insets, stars, and micro-copy along the outer perimeter.
- **Typography Pairing:** Pair 1 expressive display voice (`Anton`, `Syne`, `UnifrakturMaguntia` blackletter, or `Playfair Display` italic) with 1 clean micro-editorial font (`Space Mono` or `Inter`) for lyric lines, dates, and tracklists.
- **Essential Pure-Code FX:** Pull directly from [collage-and-zine-fx.md](../collage-and-zine-fx.md) (torn-paper SVG filter, photo-filled stars, 45° halftone Canvas burst, Xerox grunge Canvas, Y2K chrome strokes, starburst lens flares).
