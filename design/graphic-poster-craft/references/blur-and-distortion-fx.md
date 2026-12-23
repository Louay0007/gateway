# Blur, Optical Distortion, and Chromatic FX Toolkit (Pure Code)

Photoshop- and studio-lens-grade blur, warp, refraction, and optical distortion filters implemented in 100% pure CSS, SVG `<filter>`, and HTML5 Canvas—ready to drop into any poster layer.

---

## 1. Directional Motion Blur (Horizontal, Vertical, or Angled)

Uses asymmetric SVG `<feGaussianBlur stdDeviation="X Y">` to create authentic camera-pan or kinetic speed streaks without blurring the perpendicular axis:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <!-- Horizontal speed blur (streetwear, nightlife, kinetic type) -->
    <filter id="motion-blur-x" x="-20%" y="-10%" width="140%" height="120%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="22 0" />
    </filter>
    <!-- Vertical streak blur (cinematic, glass, waterfall depth) -->
    <filter id="motion-blur-y" x="-10%" y="-20%" width="120%" height="140%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="0 26" />
    </filter>
  </defs>
</svg>
```

> **Pro Tip (Sharp + Motion Trail Combo):** Duplicate the hero or headline behind itself, apply `filter: url(#motion-blur-x); opacity: 0.45;`, and keep the crisp foreground copy on top for an editorial shutter-drag effect.

---

## 2. RGB Chromatic Aberration / Lens Fringe (SVG)

Splits Red, Green, and Blue channels and offsets them horizontally to emulate vintage scanner optics, Y2K print misregistration, or analog lens fringe:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <filter id="rgb-split" x="-5%" y="-5%" width="110%" height="110%">
      <!-- Isolate Red and shift left -->
      <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
      <feOffset in="r" dx="-5" dy="0" result="r-shift" />
      <!-- Isolate Green (center anchor) -->
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
      <!-- Isolate Blue and shift right -->
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
      <feOffset in="b" dx="5" dy="0" result="b-shift" />
      <!-- Recombine with additive screen blend -->
      <feBlend in="r-shift" in2="g" mode="screen" result="rg" />
      <feBlend in="rg" in2="b-shift" mode="screen" />
    </filter>
  </defs>
</svg>
```

---

## 3. Liquid / Liquify / Heat-Wave Distortion (SVG)

Warps typography, photographs, or chrome accents into organic melted or wavy forms using `<feTurbulence>` + `<feDisplacementMap>`:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <!-- Organic liquify / melted typography & surreal distortion -->
    <filter id="liquify-warp" x="-15%" y="-15%" width="130%" height="130%">
      <feTurbulence type="turbulence" baseFrequency="0.012 0.028" numOctaves="2" seed="11" result="wave" />
      <feDisplacementMap in="SourceGraphic" in2="wave" scale="28" xChannelSelector="R" yChannelSelector="G" />
    </filter>
    <!-- Horizontal ribbed / fluted architectural glass refraction (organic SVG) -->
    <filter id="ribbed-glass" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="turbulence" baseFrequency="0.065 0.001" numOctaves="1" result="ribs" />
      <feDisplacementMap in="SourceGraphic" in2="ribs" scale="18" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
</svg>
```

> **Chromium Gotcha (Real Architectural Fluted Glass):** Never rely on a dynamically injected `data:image/png` inside SVG `<feImage>` + CSS `filter: url()` on an HTML element—Chromium often treats the `feImage` as empty and blanks the panel. For crisp, repeatable architectural cylindrical glass ribs with genuine RGB prism dispersion, render the underlying slice onto an offscreen HTML5 Canvas and sample `srcX = x + Math.sin(u * Math.PI * 0.92) * refractStrength` (with `±u * 3.2` chromatic R/B dispersion and cylindrical specular rib highlights), as demonstrated in `examples/02-monolith-architecture-exhibition.html`.

---

## 4. Dreamy Pro-Mist Bloom & Soft-Focus Diffusion (SVG)

Creates the authentic 35mm Black Pro-Mist / Y2K dreamy glow around highlights without turning the whole photo muddy:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <filter id="promist-bloom" x="-20%" y="-20%" width="140%" height="140%">
      <!-- Extract and soften highlights -->
      <feColorMatrix in="SourceGraphic" type="matrix"
        values="1.2 0 0 0 -0.25  0 1.2 0 0 -0.25  0 0 1.2 0 -0.25  0 0 0 1 0" result="bright" />
      <feGaussianBlur in="bright" stdDeviation="14" result="glow" />
      <feBlend in="SourceGraphic" in2="glow" mode="screen" />
    </filter>
  </defs>
</svg>
```

---

## 5. Selective Depth-of-Field (85mm Lens Blur) & Radial Focus Mask

Keeps the center hero razor-sharp while softly blurring outer edges—ideal for portraits, cinema, and luxury editorial posters:

```css
.dof-blur-layer {
  position: absolute;
  inset: 0;
  filter: blur(10px) saturate(1.1);
  /* Punch a clean sharp window over the focal subject */
  -webkit-mask-image: radial-gradient(ellipse 48% 54% at 50% 48%, transparent 45%, #000 88%);
  mask-image: radial-gradient(ellipse 48% 54% at 50% 48%, transparent 45%, #000 88%);
  pointer-events: none;
}
```

---

## 6. Pixel-Stretch / Slit-Scan Smear (HTML5 Canvas)

Stretches a single vertical or horizontal pixel column across a region—a signature technique in contemporary album covers, Swiss brutalism, and streetwear posters:

```js
/**
 * Smears pixel column `sourceX` across [startX, endX] on a Canvas 2D context.
 */
function pixelStretchX(ctx, sourceX, startX, endX, height) {
  const col = ctx.getImageData(sourceX, 0, 1, height);
  for (let x = startX; x < endX; x++) {
    ctx.putImageData(col, x, 0);
  }
}
```

---

## 7. Horizontal Glitch Slice & Perspective Warp

### A. Horizontal Slice Displacement (Canvas)
```js
function glitchSlice(ctx, width, height, slices = 8, maxOffset = 26) {
  for (let i = 0; i < slices; i++) {
    const y = Math.floor(Math.random() * height);
    const h = 6 + Math.floor(Math.random() * 28);
    const dx = Math.round((Math.random() - 0.5) * 2 * maxOffset);
    const strip = ctx.getImageData(0, y, width, h);
    ctx.putImageData(strip, dx, y);
  }
}
```

### B. Architectural 3D Perspective Type Plane (CSS)
```css
.perspective-plane {
  perspective: 900px;
}
.perspective-type {
  transform: rotateX(22deg) rotateY(-14deg) skewX(-6deg);
  transform-style: preserve-3d;
}
```

---

## 8. When to Use (and When to Avoid) Blur & Distortion

- **Never Over-Bloom Human Portraits:** Reserve `#promist-bloom` for **3D metallic typography, chrome highlights, and light accents**—never apply heavy screen-bloom directly onto faces or skin tones, which washes out facial detail.
- **Use intentionally:** Pair *one* hero distortion (e.g., Pro-Mist bloom on 3D chrome, motion blur trail behind a concert hero, or fluted glass over an exhibition title) with **razor-sharp supporting typography** so the poster feels controlled, never accidental.
- **Avoid stacking everything:** Never apply heavy motion blur + liquify + RGB split + glitch slice all on the same readable headline—viewers must still decode the primary message in under one second at 20% thumbnail scale.

---

## 9. True Radial Lens Chromatic Aberration & Glass Caustics (HTML5 Canvas)

Unlike uniform horizontal RGB offsets, real optical glass lenses stay razor-sharp at the center and exhibit subtle prismatic dispersion strictly toward the outer corners (`r^2` radial falloff):

```js
/**
 * Applies physical radial lens chromatic aberration (zero shift at center, crisp prismatic split at corners).
 */
function radialLensAberration(ctx, width, height, strength = 6.5) {
  const src = ctx.getImageData(0, 0, width, height);
  const out = ctx.createImageData(width, height);
  const sd = src.data, od = out.data;
  const cx = width / 2, cy = height / 2;
  const maxR = Math.hypot(cx, cy);

  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const normR = Math.hypot(dx, dy) / maxR;
      const shift = normR * normR * strength;
      const ux = normR > 0 ? dx / (normR * maxR) : 0;
      const uy = normR > 0 ? dy / (normR * maxR) : 0;

      const rx = Math.max(0, Math.min(width - 1, Math.round(x + ux * shift)));
      const ry = Math.max(0, Math.min(height - 1, Math.round(y + uy * shift)));
      const bx = Math.max(0, Math.min(width - 1, Math.round(x - ux * shift)));
      const by = Math.max(0, Math.min(height - 1, Math.round(y - uy * shift)));

      const i = (y * width + x) * 4;
      od[i]     = sd[(ry * width + rx) * 4];       // R outward
      od[i + 1] = sd[i + 1];                        // G anchored
      od[i + 2] = sd[(by * width + bx) * 4 + 2];   // B inward
      od[i + 3] = sd[i + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
}
```
