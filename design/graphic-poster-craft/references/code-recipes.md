# Code Recipes, Typography Pairings, and Color Systems

Production-ready CSS/SVG/Canvas snippets, curated Google Fonts pairings, and high-contrast 2–3 color palettes mapped directly to the 9 styles in [styles-and-emotion.md](./styles-and-emotion.md).

---

## 1. Curated Style Matrix (Fonts + Palettes)

Use these verified combinations so posters never fall back to generic system fonts or muddy palettes.

| # | Style | Display Font (Google Fonts) | Utility / Body Font | Palette (BG / Primary Ink / Signal Accent) |
| :- | :--- | :--- | :--- | :--- |
| 1 | **Tactile Craft & Imperfect Analog** | `Fraunces` (700–900, optical size) | `Plus Jakarta Sans` | `#F4EFE6` Warm Paper / `#221B15` Espresso / `#C9532B` Terracotta |
| 2 | **Distorted Cut & Punk Zine** | `Anton` or `Syne` (800) | `Space Mono` | `#111111` Ink Black / `#F5F3EC` Newsprint / `#D4FF00` Acid Lime |
| 3 | **Glass Block & Digital Materiality** | `Instrument Serif` or `Syne` | `Inter` (400–600) | `#0E1116` Deep Slate / `#F7F9FC` Frosted White / `#5B8CFF` Cobalt Glass |
| 4 | **Tech Spec & Blueprint** | `Space Grotesk` (700) | `JetBrains Mono` | `#EAECE8` Technical Gray / `#101418` Carbon / `#FF4D00` Signal Orange |
| 5 | **Neon-Noir & High-Contrast Street** | `Bebas Neue` or `Oswald` (700) | `IBM Plex Mono` | `#09090D` Obsidian / `#FFFFFF` Pure White / `#FF1E56` Crimson Neon |
| 6 | **Hero Characters & Sculptural Type** | `Bodoni Moda` or `Playfair Display` (900) | `DM Sans` | `#F8F6F1` Gallery Alabaster / `#141414` Jet / `#1C3D8C` Ultramarine |
| 7 | **Hyper-Bloom & Surreal Playfulness** | `Bricolage Grotesque` (800) | `DM Mono` | `#FFF6E5` Butter Cream / `#1E2B24` Deep Pine / `#FF6B57` Luminous Coral |
| 8 | **Digi-Cute & Trinket Archival** | `Fredoka` (700) | `Space Grotesk` | `#FAF7F2` Sticker Paper / `#1F1D2B` Plum Ink / `#FF5CA8` Bubblegum |
| 9 | **Elemental Folk & Local Heritage** | `Cormorant Garamond` (700) | `Work Sans` | `#EFE6D5` Warm Stone / `#1F2A24` Forest Ink / `#B33A2B` Vermilion |

---

## 2. Tactile Surface Recipes

### A. Print Grain & Paper Noise Overlay (Layer `z-index: 6`)

Breaks up sterile digital gradients with an inline SVG fractal noise texture:

```html
<svg class="grain-overlay" aria-hidden="true">
  <filter id="poster-grain">
    <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
    <feColorMatrix type="saturate" values="0" />
  </filter>
  <rect width="100%" height="100%" filter="url(#poster-grain)" />
</svg>
```

```css
.grain-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 6;
  opacity: 0.065; /* 0.04–0.09 depending on dark vs light bg */
  mix-blend-mode: overlay; /* use 'multiply' on light paper backgrounds */
}
```

### B. Ribbed / Fluted Glass Block Distortion

Simulates vertical architectural privacy glass over typography or photography:

```css
.fluted-glass {
  position: absolute;
  inset: 0;
  background-image: repeating-linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.16) 0px,
    rgba(255, 255, 255, 0.02) 10px,
    rgba(0, 0, 0, 0.18) 18px,
    rgba(255, 255, 255, 0.22) 24px
  );
  backdrop-filter: blur(8px) saturate(1.25);
  -webkit-backdrop-filter: blur(8px) saturate(1.25);
  border-left: 1px solid rgba(255, 255, 255, 0.18);
  border-right: 1px solid rgba(255, 255, 255, 0.12);
}
```

For genuine horizontal optical refraction on an underlying element, attach an SVG displacement filter:

```html
<svg width="0" height="0" style="position:absolute">
  <filter id="ribbed-refract">
    <feTurbulence type="turbulence" baseFrequency="0.06 0.001" numOctaves="1" result="ribs" />
    <feDisplacementMap in="SourceGraphic" in2="ribs" scale="18" xChannelSelector="R" yChannelSelector="G" />
  </filter>
</svg>
```

### C. Die-Cut Vinyl Sticker Contour

Gives icons, badges, or transparent cutouts a tactile printed sticker border:

```css
.die-cut-sticker {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 24px;
  border-radius: 999px;
  background: #D4FF00;
  color: #111111;
  border: 6px solid #FFFFFF;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28), 0 2px 0 rgba(0, 0, 0, 0.18);
  transform: rotate(-7deg);
}

/* For transparent PNG/SVG cutouts */
.cutout-sticker {
  filter:
    drop-shadow(4px 0 0 #fff)
    drop-shadow(-4px 0 0 #fff)
    drop-shadow(0 4px 0 #fff)
    drop-shadow(0 -4px 0 #fff)
    drop-shadow(0 12px 20px rgba(0, 0, 0, 0.3));
}
```

### D. 45-Degree Halftone Screen (Canvas)

Generates an authentic risograph / punk zine 45° halftone dot field inside a `<canvas>` element:

```js
function drawHalftone(canvas, color = '#111111', spacing = 12, maxRadius = 5.2) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(Math.PI / 4); // 45-degree screen angle
  const diag = Math.hypot(width, height);
  ctx.fillStyle = color;

  for (let y = -diag / 2; y < diag / 2; y += spacing) {
    for (let x = -diag / 2; x < diag / 2; x += spacing) {
      // Radial falloff from center; swap for image luminance if screening a photo
      const dist = Math.hypot(x, y) / (diag * 0.45);
      const radius = Math.max(0, (1 - dist) * maxRadius);
      if (radius > 0.4) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
```

### E. Curved Display Type (`<textPath>`)

```html
<svg viewBox="0 0 600 180" class="curved-title" aria-label="SUMMER EDITION">
  <defs>
    <path id="arch-curve" d="M 40,150 Q 300,20 560,150" fill="none" />
  </defs>
  <text font-size="64" font-weight="900" letter-spacing="4" fill="currentColor">
    <textPath href="#arch-curve" startOffset="50%" text-anchor="middle">
      SUMMER EDITION
    </textPath>
  </text>
</svg>
```

### F. Metallic Foil & Emboss Bevel

```css
.foil-badge {
  background: linear-gradient(135deg, #f6e27a 0%, #d4af37 35%, #fff5c0 52%, #b8860b 75%, #f6e27a 100%);
  color: #1a1405;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.75),
    inset 0 -1px 0 rgba(0, 0, 0, 0.35),
    0 6px 16px rgba(0, 0, 0, 0.25);
}
```

---

## 3. Typography Utility Rules

```css
/* Aggressive optical tightening for display headlines */
.display-headline {
  line-height: 0.88;
  letter-spacing: -0.03em;
  text-wrap: balance;
}

/* Crisp uppercase kickers & technical labels */
.kicker-label {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

/* Always align prices, dates, times, and spec codes */
.tabular {
  font-variant-numeric: tabular-nums;
}
```
