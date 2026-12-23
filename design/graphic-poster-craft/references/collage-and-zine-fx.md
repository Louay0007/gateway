# Procedural Collage, Zine, and Y2K Print-FX (100% Pure Code)

Reusable CSS, SVG, and HTML5 Canvas recipes for multi-photo editorial zines, K-Pop fan-art posters, punk collages, and Y2K scrapbooks—built strictly from real user-supplied photos and pure code (zero synthetic images).

---

## 1. Torn-Paper Edge Filter (Works on Any Cutout, Star, or Photo)

Applies organic hand-torn deckle edges to any `<div>`, `<img>`, or SVG `<clipPath>`:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="torn-paper" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="4" seed="7" result="noise" />
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" />
  </filter>
</svg>
```

```css
/* White torn-paper halo behind a transparent rembg hero cutout */
.torn-halo {
  filter: url(#torn-paper) drop-shadow(0 12px 24px rgba(0, 0, 0, 0.35));
}
```

---

## 2. Scissor-Cut Angular Polygon Photo Cutout

Creates the sharp, hand-trimmed magazine cutout look with a crisp `2px` white paper edge:

```css
.scissor-cut-wrap {
  filter:
    drop-shadow(2px 0 0 #FFFFFF)
    drop-shadow(-2px 0 0 #FFFFFF)
    drop-shadow(0 2px 0 #FFFFFF)
    drop-shadow(0 -2px 0 #FFFFFF)
    drop-shadow(0 14px 28px rgba(0, 0, 0, 0.45));
}
.scissor-cut {
  clip-path: polygon(22% 0%, 78% 4%, 92% 32%, 86% 68%, 100% 96%, 54% 100%, 4% 88%, 16% 52%, 8% 22%);
}
```

> **Portrait Cutout Rule:** Never use naive RGB chroma-key flood-fill on human portraits with brown/black hair against dark backdrops (it bleeds into hair and eyebrows), and **never use a coarse manual polygon `clip-path` when the user wants a clean background-removed cutout** (it leaves distracting background slivers behind shoulders and hair). Always run local `rembg` (`birefnet-general`) via `prepare-collage.mjs` or `rembg i -m birefnet-general` for hair-accurate transparent PNGs, and trace the silhouette cleanly with SVG `<feMorphology>` (Section 2B below).

### 2B. Silky-Smooth SDF Paper-Textured Die-Cut Outline on Transparent BiRefNet Cutouts (SVG)

Produces a thick, buttery-smooth, razor-sharp fibrous cardstock border + smooth ink rim and cardstock offset shadow around a transparent `rembg` cutout. **Important:** Always use circular `<feGaussianBlur>` + high-slope `<feComponentTransfer>` alpha thresholding (2D SDF smooth dilate) rather than large-radius `<feMorphology>` or `<feDisplacementMap>`, because square-kernel morphology introduces jagged box corners on curves:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="smooth-paper-outline" x="-14%" y="-14%" width="128%" height="128%" color-interpolation-filters="sRGB">
    <!-- 1. Circular Gaussian distance-field expansion -> 360-degree silky-smooth contour -->
    <feGaussianBlur in="SourceAlpha" stdDeviation="8.5" result="sdf-blur" />
    <!-- 2. High-slope alpha threshold -> razor-sharp smooth die-cut silhouette (~15px thick) -->
    <feComponentTransfer in="sdf-blur" result="smooth-mask">
      <feFuncA type="linear" slope="48" intercept="-5.5" />
    </feComponentTransfer>
    <!-- 3. Fibrous matte cardstock texture inside the colored outline -->
    <feFlood flood-color="#D2A6FF" flood-opacity="1" result="base-col" />
    <feTurbulence type="fractalNoise" baseFrequency="0.44" numOctaves="5" seed="42" result="paper-fibers" />
    <feColorMatrix in="paper-fibers" type="matrix" values="
      0.42 0    0    0 0.58
      0    0.38 0    0 0.56
      0    0    0.44 0 0.62
      0    0    0    1 0" result="paper-grain" />
    <feBlend in="base-col" in2="paper-grain" mode="multiply" result="textured-col" />
    <feComposite in="textured-col" in2="smooth-mask" operator="in" result="paper-border" />
    <!-- 4. Smooth ink rim via second circular SDF step + clean cardstock shadow -->
    <feGaussianBlur in="smooth-mask" stdDeviation="1.9" result="rim-blur" />
    <feComponentTransfer in="rim-blur" result="rim-mask">
      <feFuncA type="linear" slope="42" intercept="-6.5" />
    </feComponentTransfer>
    <feFlood flood-color="#170630" flood-opacity="1" result="ink-col" />
    <feComposite in="ink-col" in2="rim-mask" operator="in" result="ink-rim" />
    <feOffset in="rim-mask" dx="10" dy="12" result="sh-offset" />
    <feFlood flood-color="#0D031E" flood-opacity="0.7" result="sh-col" />
    <feComposite in="sh-col" in2="sh-offset" operator="in" result="hard-shadow" />
    <feMerge>
      <feMergeNode in="hard-shadow" />
      <feMergeNode in="ink-rim" />
      <feMergeNode in="paper-border" />
      <feMergeNode in="SourceGraphic" />
    </feMerge>
  </filter>
</svg>
```

> **Edge-Bleed Rule for Side- or Bottom-Cropped Cutouts:** Never let a portrait's flat original photo border (such as a cropped back/shoulder on the right edge or flat-cut waist/ankles at the bottom) float exposed in mid-air with an outline wrapped down the straight cut! Anchor any side-cropped portrait flush to that matching canvas edge (so the cropped side bleeds naturally off-frame and the subject faces inward), and tuck any flat-cropped bottom edge cleanly behind a footer bar, film strip, or canvas bleed.

> **Editorial Zine Authenticity Rule (No Corny Text Rectangles):** Avoid scattering generic rectangular slogan boxes or boxy UI dashboard/stat-bar widgets across a zine collage. Instead, fill negative space with expressive **textless graphic shapes** (paper-textured die-cut 5-point/4-point stars, bold graphic asterisks, starburst/scalloped photo cutouts, pixel sprites) and keep copy disciplined to one sculptural hero headline plus a minimal masthead and barcode colophon.

---

## 3. Photo-Filled 5-Point Star Frame (With Crimson or Torn Border)

```html
<svg viewBox="0 0 300 300" width="320" height="320">
  <defs>
    <clipPath id="star-mask">
      <polygon points="150,10 189,106 292,113 213,179 238,280 150,225 62,280 87,179 8,113 111,106" />
    </clipPath>
  </defs>
  <!-- Inset secondary user photo clipped inside the star -->
  <image href="./photo-2.jpg" width="300" height="300" preserveAspectRatio="xMidYMid slice" clip-path="url(#star-mask)" />
  <!-- Bold accent star outline -->
  <polygon points="150,10 189,106 292,113 213,179 238,280 150,225 62,280 87,179 8,113 111,106"
           fill="none" stroke="#E11D48" stroke-width="7" stroke-linejoin="miter" />
</svg>
```

---

## 4. Oversized 45° Halftone Dot Burst (HTML5 Canvas)

Draws a punchy pop-art / zine 45° halftone dot field behind a hero cutout:

```js
function drawHalftoneBurst(canvas, { color = '#2B7DE9', spacing = 14, maxR = 6.2 } = {}) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(Math.PI / 4);
  const diag = Math.hypot(w, h);
  ctx.fillStyle = color;

  for (let y = -diag / 2; y < diag / 2; y += spacing) {
    for (let x = -diag / 2; x < diag / 2; x += spacing) {
      const d = Math.hypot(x, y) / (diag * 0.42);
      const r = Math.max(0, (1 - d * d) * maxR);
      if (r > 0.6) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
```

---

## 5. Distressed Xerox / Photocopy Grunge Backdrop (Canvas)

Generates authentic high-contrast photocopy charcoal grain and brush-stroke grit with zero external texture files:

```js
function drawXeroxGrunge(canvas, dark = '#121212', light = '#E5E5E0') {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);

  // Diagonal dry-brush charcoal bands
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.32);
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = `rgba(18, 18, 18, ${0.15 + Math.random() * 0.45})`;
    const y = (Math.random() - 0.5) * h * 1.4;
    const bh = 18 + Math.random() * 75;
    ctx.fillRect(-w, y, w * 2, bh);
  }
  ctx.restore();

  // High-contrast Xerox speckle threshold
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 95;
    const v = d[i] + n > 128 ? 232 : 20;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}
```

---

## 6. Full-Bleed Tiled Repeating Backdrop Typography

```css
.tiled-backdrop-type {
  position: absolute;
  inset: -40px;
  z-index: 2;
  font-family: 'Anton', Impact, sans-serif;
  font-size: 164px;
  line-height: 0.86;
  letter-spacing: -0.02em;
  text-transform: uppercase;
  color: #F4E06D;
  word-break: break-all;
  overflow: hidden;
  pointer-events: none;
}
```

---

## 7. Y2K Chrome / Outline Bubble Type + Starburst Lens Flares

```html
<!-- Multi-stroke bubble/outline display title -->
<svg viewBox="0 0 700 180" width="620">
  <defs>
    <linearGradient id="y2k-chrome" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" />
      <stop offset="48%" stop-color="#C8E6FF" />
      <stop offset="52%" stop-color="#5B78A8" />
      <stop offset="100%" stop-color="#F2FAFF" />
    </linearGradient>
  </defs>
  <text x="50%" y="128" text-anchor="middle" font-size="112" font-weight="900"
        fill="url(#y2k-chrome)" stroke="#111111" stroke-width="18"
        stroke-linejoin="round" style="paint-order: stroke fill;">
    KISS &amp; TELL
  </text>
</svg>
```

```css
/* Additive 4-point starburst lens flare */
.lens-flare {
  position: absolute;
  width: 140px;
  height: 140px;
  background:
    radial-gradient(ellipse 50% 8% at 50% 50%, #FFFFFF 0%, transparent 100%),
    radial-gradient(ellipse 8% 50% at 50% 50%, #FFFFFF 0%, transparent 100%),
    radial-gradient(circle at 50% 50%, rgba(255,255,255,0.85) 0%, transparent 45%);
  mix-blend-mode: screen;
  pointer-events: none;
}
```

---

## 8. Scrapbook Micro-Components (Pure HTML/CSS/SVG)

### A. Ransom-Note Cutout Letter Tiles
```css
.ransom-tile {
  display: inline-block;
  padding: 2px 10px;
  font-weight: 900;
  line-height: 1;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.28);
}
/* Alternate bg/color/rotation per letter: rotate(-6deg), rotate(5deg), etc. */
```

### B. Film-Strip Inset Photo Sidebar (Ref 7 Style)
```css
.film-frame {
  width: 240px;
  height: 185px;
  border-radius: 14px;
  border: 2.5px solid #FFFFFF;
  overflow: hidden;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
}
.film-frame img { width: 100%; height: 100%; object-fit: cover; }
```

### C. Weaving Red String + Letter Beads (SVG Overlay)
```html
<svg class="string-overlay" viewBox="0 0 1080 1440" style="position:absolute;inset:0;z-index:5;pointer-events:none">
  <path d="M220,460 C460,510 580,580 340,650 C180,700 660,760 590,850 C490,940 280,990 380,1080"
        fill="none" stroke="#B91C1C" stroke-width="3.5"
        style="filter: drop-shadow(0 4px 5px rgba(0,0,0,0.45))" />
</svg>
```

### D. Procedural SVG Barcode Widget
```html
<svg viewBox="0 0 220 68" width="200" height="62" aria-hidden="true">
  <rect width="220" height="68" fill="#FFFFFF" />
  <g fill="#111111">
    <rect x="12" y="8" width="4" height="52" /><rect x="20" y="8" width="2" height="52" />
    <rect x="26" y="8" width="6" height="52" /><rect x="38" y="8" width="2" height="52" />
    <rect x="44" y="8" width="8" height="52" /><rect x="58" y="8" width="3" height="52" />
    <rect x="66" y="8" width="5" height="52" /><rect x="76" y="8" width="2" height="52" />
    <rect x="84" y="8" width="7" height="52" /><rect x="96" y="8" width="3" height="52" />
    <rect x="104" y="8" width="6" height="52" /><rect x="116" y="8" width="2" height="52" />
    <rect x="124" y="8" width="8" height="52" /><rect x="138" y="8" width="3" height="52" />
    <rect x="146" y="8" width="5" height="52" /><rect x="156" y="8" width="2" height="52" />
    <rect x="164" y="8" width="7" height="52" /><rect x="178" y="8" width="4" height="52" />
    <rect x="188" y="8" width="2" height="52" /><rect x="196" y="8" width="6" height="52" />
  </g>
</svg>
```
