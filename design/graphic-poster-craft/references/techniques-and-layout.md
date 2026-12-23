# Poster Techniques, Layout Architecture, and Execution

Use these structural and technical methods to translate an art direction into a crisp, production-grade poster in HTML/CSS, Canvas, SVG, or print workflows.

## 1. Visual Communication Rules

- **One Idea Rule**: Every poster serves one primary message and one call to action.
- **50 to 75 Word Ceiling**: Headline (2 to 6 words), subhead (4 to 10 words), and structured metadata (date, location, price, handle). Move anything longer off the poster.
- **Viewing Distance Check**: Design for 10 feet away (or a 200px phone thumbnail), never solely at 100% desktop zoom.

## 2. Layout Architectures

- **2.5D Depth Sandwich**: Order layers deliberately so elements interact in space instead of sitting in flat boxes:
  1. `z-index: 1` Background surface (organic SVG split curve, diagonal slash, grid, or darkened scene).
  2. `z-index: 2` Oversized backdrop typography (vertical rotated text, stretched condensed display, or curved SVG `<textPath>`).
  3. `z-index: 3` Ground contact shadow and rear framing props.
  4. `z-index: 4` Isolated hero subject with directional `drop-shadow()`.
  5. `z-index: 5` Foreground die-cut stickers, blurred bokeh props (`filter: blur(6px)`), and primary price/CTA lockups.
  6. `z-index: 6` Full-bleed subtle grain, ribbed glass overlay, or fold texture (`pointer-events: none`).
- **Billboarding (Series Design)**: When designing 3+ posters for a campaign, lock the grid, typography scale, and logo placement while varying colorway and hero silhouette so the posters link together visually like a unified wall display.
- **Asymmetric Tension**: Offset the hero subject off-center (rule of thirds or diagonal axis) and counterbalance its visual weight with a tight typographic block in the opposing quadrant.
- **Candid Crop**: Let the hero subject or oversized display type bleed past the canvas edges to create immediacy and scale.

## 3. Typography Craft

- **Aggressive Scale Ratios**: Maintain at least a 3:1 to 6:1 size ratio between display headline and supporting copy.
- **Liquid vs. Rigid Contrast**: Pair one expressive display voice (bubbly, condensed, distressed, or calligraphic) with one disciplined utility voice (geometric sans or monospace).
- **Tabular Precision**: Apply `font-variant-numeric: tabular-nums` to prices, dates, times, and technical codes.
- **Optical Tightening**: Tighten line-height (`0.85` to `0.98`) on all-caps display headlines and open letter-spacing (`0.08em` to `0.18em`) on small uppercase kicker labels.

## 4. Tactile Surface Techniques in Code

- **Ribbed Glass Block Effect**: Layer vertical repeating semi-transparent linear gradients with subtle `backdrop-filter: blur()` and horizontal SVG displacement (`feDisplacementMap`) to simulate architectural privacy glass.
- **45-Degree Halftone Screening**: Convert grayscale luminance values into rotated grid circles on HTML5 Canvas for authentic zine/risograph print feel.
- **Die-Cut Sticker Contours**: Wrap vector icons or transparent cutouts with a thick uniform outer stroke (`stroke-width: 8px` to `14px`, `stroke-linejoin: round`) plus a tight offset drop shadow and slight tilt (`-12deg` to `12deg`).
- **Print Grain and Paper Texture**: Overlay an inline SVG `<feTurbulence type="fractalNoise">` filter at `4%` to `9%` opacity with `mix-blend-mode: overlay` or `multiply` to break up sterile flat digital gradients.
- **Foil and Emboss Cues**: Simulate print finishes digitally using tight specular highlights (`1px` light top-bevel + dark bottom-bevel) or angled metallic linear gradients for luxury badges and borders.

## 5. High-DPI Export Checklist

- Set artboard to exact target dimensions (`1080x1440` for 3:4, `1080x1920` for 9:16) and render at `deviceScaleFactor: 2` (2160px wide) for crisp print and retina display.
- Always await `document.fonts.ready` and image decode completion before capturing PNG output.
- Inspect every margin to ensure zero clipped descenders, balanced breathing room, and legible contrast.
