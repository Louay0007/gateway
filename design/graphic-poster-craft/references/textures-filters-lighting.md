# Physical Textures, Photographic Filters, and Studio Lighting

Production-grade CSS and SVG recipes for replacing sterile digital flatness with authentic print materiality, cohesive film grading, and physically believable lighting.

---

## 1. Physical Paper Stock Profiles

Never use pure `#FFFFFF` or pure `#000000` for poster grounds. Pick an ink-honest paper stock tinted toward the poster's emotional temperature:

| Stock | Ground Hex | Primary Ink | Grain Opacity | Blend Mode | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Uncoated Cotton Rag** | `#F5F1E8` | `#171513` | `0.06` | `multiply` | Galleries, editorial, artisanal food, books |
| **Japanese Washi Fiber** | `#EFEAE0` | `#141210` | `0.075` | `multiply` | Culinary, cultural, tea, architecture |
| **Vintage Newsprint** | `#E8E2D2` | `#161512` | `0.09` | `multiply` | Punk zines, concerts, street flyers |
| **Matte Sumi Black** | `#0D0C0B` | `#F2EBE0` | `0.055` | `overlay` | Nocturnal dining, cinema, luxury, audio |
| **Warm Kraft Paper** | `#C9B293` | `#1E1711` | `0.085` | `multiply` | Markets, coffee roasters, craft goods |

### Organic Washi / Cotton Paper Grain (Inline SVG)
```html
<svg class="paper-grain" aria-hidden="true">
  <filter id="washi-grain">
    <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="4" stitchTiles="stitch" />
    <feColorMatrix type="saturate" values="0" />
    <feComponentTransfer>
      <feFuncA type="linear" slope="0.9" />
    </feComponentTransfer>
  </filter>
  <rect width="100%" height="100%" filter="url(#washi-grain)" />
</svg>
```

---

## 2. Print Processes & Physical Finishes

### A. Risograph Overprint & Ink Misregistration
Layer two ink plates with `mix-blend-mode: multiply` and offset the second plate by `2px–3px` so overlapping areas naturally mix into a third ink tone:
```css
.riso-plate-a { color: #E63926; mix-blend-mode: multiply; }
.riso-plate-b { color: #1D4ED8; mix-blend-mode: multiply; transform: translate(2.5px, 1.5px); }
```

### B. Subtle Folded Poster Creases (Quarter-Fold Print Feel)
```css
.paper-fold {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 6;
  background:
    linear-gradient(90deg, transparent 49.7%, rgba(0,0,0,0.14) 49.95%, rgba(255,255,255,0.22) 50.1%, transparent 50.5%),
    linear-gradient(180deg, transparent 49.7%, rgba(0,0,0,0.12) 49.95%, rgba(255,255,255,0.18) 50.1%, transparent 50.5%);
  mix-blend-mode: soft-light;
}
```

### C. Letterpress Deboss & Blind Emboss
```css
/* Dark ink pressed into warm cotton paper */
.letterpress {
  color: #1D1916;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.55), 0 -0.5px 0 rgba(0, 0, 0, 0.35);
}

/* Inkless blind deboss on matte stock */
.blind-deboss {
  color: rgba(0, 0, 0, 0.04);
  text-shadow: 0 1px 1px rgba(255, 255, 255, 0.6), 0 -1px 1px rgba(0, 0, 0, 0.18);
}
```

---

## 3. Photographic Filters & Film Grading

Raw photographs often look pasted onto a graphic layout. Grade every photo into the poster's ink world:

### A. Matte Print Black Curve (CSS)
Lifts harsh digital blacks and warms midtones slightly so photos feel printed on matte stock:
```css
.photo-print-grade {
  filter: contrast(1.06) saturate(0.94) brightness(0.98);
}
```

### B. SVG `<feColorMatrix>` Duotone Grade (Example: Obsidian + Vermilion)
```html
<svg width="0" height="0" style="position:absolute">
  <filter id="duotone-vermilion">
    <feColorMatrix type="matrix" values="
      0.78 0.16 0.06 0  0.04
      0.18 0.14 0.05 0  0.02
      0.12 0.10 0.04 0  0.02
      0    0    0    1  0" />
  </filter>
</svg>
```

### C. Silver-Gelatin High-Contrast B&W (Editorial / Documentary)
```css
.photo-silver-gelatin {
  filter: grayscale(1) contrast(1.22) brightness(0.96);
}
```

### D. Subtle Film Halation (Warm Glow on Specular Highlights)
Duplicate or layer a soft crimson/amber bloom over bright highlights using `mix-blend-mode: screen` at `12%–20%` opacity (`filter: blur(18px) saturate(1.8)`).

---

## 4. Studio Lighting & Physical Grounding

### A. 3-Layer Realistic Shadow Stack
Never rely on a single flat `drop-shadow()`. Stack three physical shadow planes beneath isolated objects:
```css
.grounded-hero {
  filter:
    drop-shadow(0 4px 6px rgba(0, 0, 0, 0.48))      /* Tight contact occlusion */
    drop-shadow(0 18px 26px rgba(0, 0, 0, 0.32))    /* Mid ambient shadow */
    drop-shadow(0 42px 64px rgba(0, 0, 0, 0.22));   /* Wide soft penumbra */
}
```

### B. Ambient Light Wrap (for Photo Cutouts)
When placing a cutout subject onto a colored or moody poster background, apply a subtle inner edge tint (`box-shadow: inset ...` or feathered mask) so the subject's rim picks up ambient color from the background instead of looking cut-and-pasted.

### C. Chiaroscuro Directional Light Pool
Use a single quiet off-center radial light pool (`opacity: 0.12–0.22`) behind the hero subject to guide the viewer's eye without adding a single decorative shape:
```css
.light-pool {
  background: radial-gradient(
    ellipse 52% 46% at 48% 55%,
    rgba(196, 110, 56, 0.18) 0%,
    rgba(13, 12, 11, 0) 68%
  );
}
```

### D. Holographic Foil Sheen, Specular Glints & Face-Safe Prismatic Glitter
For Y2K, pop-zine, collectible, or glossy editorial posters, add physical shine in three disciplined layers without washing out human faces:
1. **Diagonal Iridescent Foil Sweep (Layer 2 behind subjects + subtle top gloss at `10%–14%` `mix-blend-mode: screen`):** Multi-stop pastel prism bands (lavender, white, pink, mint) angled at `122deg–135deg`.
2. **Additive Specular Diamond Glints (`mix-blend-mode: screen`):** Anchor 4-point and 45°-rotated starburst glints strictly onto metallic 3D typography, glass lenses, chrome charms, and glossy objects—never over skin or faces.
3. **Face-Safe Prismatic Glitter Canvas:** Scatter fine micro-glitter specks and tiny curved 4-point diamond twinkles across the background and chrome margins while **explicitly excluding the hero portrait's face & collarbone bounding box** (`inFaceSafeZone(x, y)`) so skin stays crisp and artifact-free.

---

## 5. Physical Print Finishes & Surface Materials (Pure Code)

### A. Letterpress Deboss & Blind Emboss
Simulate crisp ink pressed physically into heavy cotton stock using tight 1px opposing specular/shadow bevels:
```css
/* Recessed letterpress impression into light cotton paper */
.letterpress-deboss {
  color: #1D1814;
  text-shadow:
    0 1px 0 rgba(255, 255, 255, 0.72),
    0 -1px 0 rgba(20, 14, 10, 0.28);
}

/* Raised blind emboss on warm cream paper */
.blind-emboss {
  color: #EDE4D4;
  text-shadow:
    -1px -1px 1px rgba(255, 255, 255, 0.85),
     1.5px 1.5px 2px rgba(32, 24, 16, 0.24);
}
```

### B. Metallic Hot-Foil Stamping (Gold / Silver / Copper)
Combine a multi-stop angled specular gradient clipped to text with fine paper-grain interference so foil looks physically stamped rather than flat yellow:
```css
.hot-foil-gold {
  background: linear-gradient(
    125deg,
    #8A6218 0%,
    #E6BE5A 22%,
    #FFF3C4 36%,
    #B88628 52%,
    #F3D27A 74%,
    #7B5412 100%
  );
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 1px 0 rgba(255, 248, 220, 0.45)) drop-shadow(0 2px 3px rgba(20, 12, 4, 0.38));
}
```

### C. Brushed Anodized Aluminum / Titanium Surface
Layer fine horizontal micro-striations (`repeating-linear-gradient(90deg, ...)`) over a subtle diagonal tonal gradient for Braun/Leica-style industrial hardware backdrops:
```css
.brushed-metal {
  background:
    repeating-linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.04) 0px,
      rgba(0, 0, 0, 0.03) 1px,
      transparent 2px,
      transparent 4px
    ),
    linear-gradient(135deg, #D5D8DD 0%, #B8BEC7 42%, #E3E6EB 68%, #9EA5B0 100%);
}
```
