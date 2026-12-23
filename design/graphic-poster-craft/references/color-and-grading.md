# Senior Color Science, OKLCH Harmony, and Multi-Photo Grading

Amateurs pick hex colors in isolation and drop raw photos directly onto a canvas. Senior art directors engineer **perceptual color harmony**, unify multi-source photography onto one cohesive film stock, and account for physical print gamut limits.

---

## 1. Perceptual Color Systems with `oklch()`

Standard hex/HSL makes yellows look blindingly bright and blues look dark at the same nominal "lightness." Use CSS `oklch(L C H)` (or verify perceptual lightness contrast) when tuning poster palettes:

- **Dominant Ground (`60%`):** Low chroma (`C: 0.01–0.05`) tinted warm (`H: 60–90`) or cool obsidian (`L: 0.12–0.16, C: 0.01–0.03`). Avoid lifeless pure `#808080` mid-grays.
- **Structural Mid-Tone (`30%`):** Controlled saturation (`C: 0.08–0.15`) that frames the hero without competing with text legibility.
- **Razor Signal Accent (`10%`):** High chroma (`C: 0.18–0.28`) reserved strictly for focal anchors, prices, dates, or datum pins (e.g., Swiss vermilion `oklch(0.58 0.22 29)`, Klein cobalt `oklch(0.49 0.25 264)`, acid chartreuse `oklch(0.92 0.24 122)`).

```css
:root {
  --ground: oklch(0.94 0.02 85);    /* Warm alabaster cotton stock */
  --ink:    oklch(0.18 0.01 260);   /* Deep carbon ink */
  --accent: oklch(0.57 0.22 28);    /* Swiss signal vermilion */
}
```

---

## 2. Multi-Photo Harmonization (Unifying Mismatched Shots)

When a poster combines 2–4 real photographs shot under different lighting (e.g., a warm indoor restaurant dish beside a cooler daylight dessert, or multiple user portraits in a zine), **apply one shared SVG `<feColorMatrix>` grading filter across every photograph** so their black points, white balance, and shadow tint lock into a single visual world.

### Drop-In Film Stock & Editorial LUT Matrices (Pure SVG)

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <!-- 1. Warm Editorial Culinary / Kodak Portra 400 Feel (warm golden highlights, rich shadows) -->
    <filter id="lut-portra-warm">
      <feColorMatrix type="matrix" values="
        1.07  0.02  0.00  0  0.010
        0.01  1.02  0.00  0  0.004
        0.00  0.00  0.93  0  0.000
        0     0     0     1  0" />
    </filter>

    <!-- 2. Nocturnal Neon-Noir / Cinestill 800T Feel (cool teal-cobalt shadows, crisp warm highlights) -->
    <filter id="lut-cinestill-800t">
      <feColorMatrix type="matrix" values="
        1.06 -0.02  0.00  0  0.000
       -0.01  1.02  0.02  0  0.006
        0.02  0.03  1.10  0  0.018
        0     0     0     1  0" />
    </filter>

    <!-- 3. Editorial Lavender / Cool Y2K Magazine Print (natural skin, soft plum shadows) -->
    <filter id="lut-magazine-lilac">
      <feColorMatrix type="matrix" values="
        1.03  0.00  0.02  0  0.008
        0.00  1.00  0.00  0  0.002
        0.03  0.00  1.08  0  0.022
        0     0     0     1  0" />
    </filter>

    <!-- 4. High-Contrast Silver-Gelatin Darkroom B&W (Ilford HP5) -->
    <filter id="lut-ilford-hp5">
      <feColorMatrix type="matrix" values="
        0.34  0.54  0.12  0 -0.03
        0.34  0.54  0.12  0 -0.03
        0.34  0.54  0.12  0 -0.03
        0     0     0     1  0" />
    </filter>
  </defs>
</svg>
```

> **Matte Print Black Lift Rule:** Real offset and risograph inks never print pure `#000000`. Lifting shadow blacks slightly (`+0.01` to `+0.02` offset in the 5th column of `<feColorMatrix>`, or layering a `3%` paper tint in `lighten` mode) instantly gives harsh digital photos tactile matte-paper authenticity.

---

## 3. True Two-Ink Risograph Overprint Simulation

Real risograph posters print two translucent spot inks over warm paper so overlapping areas create a rich third multiply tone:
- Keep paper stock warm (`#F4ECE0` or `#F6ECD8`).
- Put Ink Plate A (e.g., Vermilion `#C63A1A`) and Ink Plate B (e.g., Calamansi Gold `#F4B92B` or Federal Blue `#1D4ED8`) on separate layers with `mix-blend-mode: multiply`.
- Introduce subtle `3px–5px` plate misregistration on bold headlines or halftone dot bursts to signal authentic hand-pulled print craft.

---

## 4. RGB-to-CMYK Print Gamut Awareness

Digital posters designed in sRGB often rely on luminous neons that **cannot be reproduced in standard 4-color CMYK offset printing**:

| sRGB Color Class | Example Hex | CMYK Offset Behavior | Senior Production Guidance |
| :--- | :--- | :--- | :--- |
| **Acid Lime / Chartreuse** | `#D4FF00` | Shifts muddy olive-yellow in CMYK | Specify **Pantone 809 C** fluorescent spot plate or Risograph Fluorescent Yellow/Green ink. |
| **Electric Klein Cobalt** | `#1E4FFF` | Shifts darker muted navy-purple in CMYK | Specify **Pantone 2728 C / Reflex Blue** spot plate, or test proof at lower chroma. |
| **Hot Neon Pink / Magenta** | `#FF1E8E` | Loses luminous pop in standard CMYK | Specify **Pantone 806 C** or Risograph Fluorescent Pink plate. |
| **Rich Earthy / Archival Tones** | `#C63A1A`, `#103523`, `#F4ECE0` | **100% CMYK Safe** | Prints reliably on standard 4-color offset and digital indigo presses. |

> `scripts/audit-poster.mjs` automatically detects out-of-gamut RGB neon colors and prints a **Spot-Ink / Pantone advisory** so you never get surprised at the print shop.
