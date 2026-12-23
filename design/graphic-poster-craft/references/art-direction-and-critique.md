# Senior Art Direction, Visual Concept, and 10-Point Jury Critique

Technique alone produces competent decoration; **concept, spatial tension, and disciplined subtraction** produce senior gallery-grade graphic posters. Use this guide *before* writing HTML/CSS and *during* visual QA.

---

## 1. The One-Idea Concept Framework (Before Touching Code)

Every memorable poster starts with **one sharp visual hook** that makes the viewer pause in under one second. Choose one conceptual mechanism before selecting colors or effects:

| Mechanism | How It Works | Example Application |
| :--- | :--- | :--- |
| **Material Interruption** | Slice or refract the subject through an unexpected physical medium. | Brutalist concrete tower refracted through a real 26mm fluted architectural glass column (`02-monolith-architecture-exhibition.html`). |
| **Typographic Physicality** | Treat the headline itself as a window, sculpture, or physical object interacting with the hero. | Giant `KUSINA` display letters photo-masked with golden Kare-Kare while a BiRefNet sizzling cast-iron skillet overlaps in 2.5D (`01-filipino-food-menu.html`). |
| **Scale Inversion** | Blow up one tiny detail (a dial, a single numeral, a citrus slice, a letterform) to monumental architectural scale. | Giant `M3` model numeral counterbalancing a precision-lit 35mm rangefinder (`04-m3-analog-camera-ad.html`). |
| **Chiaroscuro Silence (*Ma*)** | Let 45%+ quiet darkness or warm blank stock frame one razor-sharp focal tension point. | Obsidian sky holding crisp curatorial serif typography at 21:1 contrast above a concrete peak. |
| **Kinetic / Optical Energy** | Imply sound, speed, or heat through directional streaks, rising steam, or iridescent studio reflections. | Three.js liquid-chrome harmonic knot hovering over slit-scan light streaks (`03-pulse-live-tour.html`). |
| **Visual Wit / Juxtaposition** | Pair two contrasting worlds (e.g., analog 1954 brass mechanics vs. Swiss vector tolerance callouts, or classical typography vs. raw hand-torn risograph splits). | Precision Swiss blueprint vectors pinning exact mechanical points on a warm vintage camera. |

---

## 2. Spatial Zone Blueprint & Eye-Path Engineering

Map the `1080 × 1440` canvas into three deliberate weight zones before coding:

1. **Primary Focal Zone (`55%–65%` visual weight):** One unmistakable silhouette, photograph, or 3D sculpture. Never split primary focus across two equal-sized subjects fighting for dominance.
2. **Quiet Counterweight (`25%–35%` visual weight):** Intentional negative space (textured sky, paper stock, or tonal shadow) that gives the eye a landing pad for display typography and curatorial copy.
3. **Anchor & Logistics Margin (`10%–15%` visual weight):** Locked strictly to gridlines (top institutional/index strip, bottom 3-column metadata or CTA bar).

### Four Proven Eye-Path Vectors
- **Diagonal Tension (`↘` or `↙`):** Hero anchored bottom-right or top-right; headline and counterweight lock upper-left/bottom-left. Creates instant kinetic movement.
- **Central Monolith (`↓`):** Towering vertical centerpiece anchored bottom-center with tucked backdrop type behind its apex and balanced quiet flanks.
- **Asymmetric Split (`|` or `/`)**: Organic torn-paper or razor-sharp Swiss diagonal dividing two contrasting color worlds so the eye zig-zags intentionally from Dish/Item 01 -> 02 -> 03.
- **Poster-in-Poster Gallery Frame (`□`):** Generous `72px–96px` matte museum border compressing all visual drama inside a tight central window.

---

## 3. The 10-Point Senior Art Director Jury Scorecard

Before shipping any poster, score the rendered **2× PNG** AND **20% Thumbnail** strictly on all 10 criteria. Any score below **8.5 / 10** requires a targeted polish pass before delivery:

| # | Criterion | Senior Bar (9–10 / 10) | Instant Fail Trigger |
| :--- | :--- | :--- | :--- |
| **1** | **Concept & Hook** | One clear, memorable visual idea registers immediately. | Generic 3-card template or disconnected clipart. |
| **2** | **1-Second Glanceability** | Headline + hero silhouette read cleanly at `20%` thumbnail scale. | Muddy silhouette or illegible title when squinted. |
| **3** | **Scale Contrast & Hierarchy** | Aggressive `3:1` to `6:1` ratio between display, subhead, and metadata. | Equal-weight boxes where everything shouts at once. |
| **4** | **Micro-Typography Craft** | Culturally authentic 2-font pairing, tight display leading, clean rag, zero orphans, `tabular-nums`, zero em dashes (`—`). | System font fallback, awkward 1-word orphan wrap, wrong cultural voice, or em dashes. |
| **5** | **Color Harmony (60-30-10)** | Disciplined 2–3 color system with warm/cool neutral cohesion and WCAG legibility. | Muddy midtones, neon clutter, or low-contrast text over photos. |
| **6** | **Photo Harmonization & Cutouts** | Mismatched photos color-graded into one world; hair/object BiRefNet cutouts have smooth edges and zero background slivers. | Raw ungraded snapshots, jagged polygon edges, or exposed flat bottom/side crop lines floating in mid-air. |
| **7** | **Tactile Materiality & Depth** | Authentic surface texture (woven paper, riso halftones, fluted glass, film grain, 3-layer studio shadows). | Flat sterile CSS boxes or ungrounded floating cutouts. |
| **8** | **Spatial Balance & Subtraction** | Negative space breathes; zero additive clutter creep; zero accidental element collisions. | Crowded corners, 4+ competing 3D toys, or text kissing edges. |
| **9** | **Portrait / Subject Clarity** | Human faces and hero products stay crisp and natural; bloom/glitter strictly masked off skin. | Over-bloomed glowing faces or glitter specks landing on skin. |
| **10** | **Technical & Print Hygiene** | `scripts/audit-poster.mjs` passes with 0 errors; crisp 2× retina export (`2160×2880`); pre-press bleed ready when needed. | Clipped descenders, broken images, or unverified HTML. |

---

## 4. Anti-AI-Slop & Anti-SaaS-Trope Prohibition

Print and social posters must read like **authentic graphic design** (Photoshop / Illustrator / InDesign), NEVER like a dark-mode Tailwind SaaS landing page screenshot or clumsy Photoshop composite. Strictly eliminate these tells before shipping:

- **No Glowing "Live Status Dots":** Never place a glowing cyan/green pulse dot (`●`) next to a city name, date, or kicker on a poster. Use plain typographic alignment and spacing instead.
- **No Web UI Buttons or Boxed Arrow Icons:** Posters are not clickable web pages. Replace web pill buttons (`[ MESSAGE US [->] ]`) with bold typographic closing lockups, editorial rules, or physical print stamps/coupons.
- **No SaaS `01 / 02 / 03` Feature Columns or Corny HUD Pills:** Avoid numbered 3-column landing-page feature rows (`01 ... 02 ... 03 ...`), generic `SYS.QA // 100% VERIFIED` cyber-jargon pills, and glowing circuit-trace node backgrounds. Use clean hairline index strips or pure editorial typography.
- **No Redundant or Lighting-Mismatched Cutouts:** Never slap a flatly lit studio cutout (e.g., a loose GPU shot under white studio softboxes) on top of a moody dark-lit scene that already contains that hardware. Only composite cutouts when their **key-light direction, shadow hardness, color temperature, and narrative role** genuinely belong to the same physical world.
- **No Generic AI Copywriting Clichés:** Replace hollow hype headlines (*"Built to Dominate"*, *"Elevate Your Experience"*, *"Unleash the Future"*) with concrete, direct commercial clarity (*"Custom Gaming PCs"*, *"Hand-Pulled Ramen"*, *"Same-Day Fold & Press"*).
