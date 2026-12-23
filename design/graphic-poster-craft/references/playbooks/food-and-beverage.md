# Playbook: Food, Beverage, Cafe, and Restaurant Posters

Use this playbook for **ramen shops, cafes, bakeries, fine dining, cocktail bars, street food, and beverage launches**.

---

## 1. Visual Philosophy: Appetite & Cultural Authenticity

Food posters fail when they look sterile, overly technical, or cluttered with fake 3D gimmicks. Let **honest materiality, warm/appetite-driven color, and cultural typography** do the heavy lifting.

- **If the user provides real food photography:** Let the photo own 55–65% of the canvas with generous negative space (*Ma*). Grade gently for warmth and matte print blacks (`contrast(1.06) saturate(1.06)`). **Never** surround a real food photo with floating 3D rings, particles, or neon shards.
- **If no photo is provided:** Use bold, iconic **pure-vector editorial illustration** (e.g., Yusaku Kamekura-inspired vermilion sun + lacquer bowl for Japanese ramen, or warm paper-cutout carafe for an indie cafe).

---

## 2. Sub-Domain Recipes

| Sub-Domain | Recommended Archetype | Font Pairing | Palette & Paper Stock |
| :--- | :--- | :--- | :--- |
| **Japanese Ramen / Izakaya / Tea** | Japanese *Ma* + Vertical *Tategaki* | `Shippori Mincho` + `Zen Kaku Gothic New` | Matte Sumi Black `#0D0C0B` / Ivory `#F2EBE0` / Vermilion `#C83625` & Gold `#C8A26A` |
| **Artisanal Cafe / Bakery** | Tactile Craft + Die-Cut Price Sticker | `Fraunces` or `Playfair Display` + `Plus Jakarta Sans` | Uncoated Cotton `#F4EFE6` / Espresso `#221B15` / Terracotta `#C9532B` |
| **Fine Dining / Wine Bar** | Poster-in-Poster Gallery Frame | `Cormorant Garamond` + `Inter` | Warm Stone `#EFEAE0` / Charcoal `#171513` / Deep Burgundy `#6E1E26` |
| **Late-Night Grill / Street Food** | High-Contrast Editorial Crop | `Bebas Neue` or `Oswald` + `DM Sans` | Charcoal `#12100E` / Cream `#F7F2E8` / Chili Red `#E03422` |
| **Filipino / Southeast Asian Heritage Menu** | Sunlit Broadsheet Grid + Heritage Sun/Banig Motifs | `Playfair Display` + `Plus Jakarta Sans` | Warm Abaca Cream `#F4ECE0` / Banana-Leaf Forest `#163B29` / Palayok Terracotta `#B53E21` & Calamansi Gold `#C98C1E` |

---

## 3. Food Poster Anti-Patterns

- Never use **developer monospace** (`IBM Plex Mono`, `JetBrains Mono`) on traditional/fine dining or Japanese culinary posters.
- Never use quirky bakery serifs (`Fraunces`) on Japanese or luxury dining.
- Never use cold sickly greens or muddy grays behind food—keep neutrals warm-tinted.
- Always format prices (`¥1,180`, `₱420`, `$6.50`) and hours (`18:00 — 02:00`) with `font-variant-numeric: tabular-nums`.
- **Circular Stamp Seals (`<textPath>`):** Always reverse the bottom arc sweep (`sweep-flag="0"`, e.g. `M 19,80 A 61,61 0 0,0 141,80`) so bottom-curve stamp text reads upright left-to-right instead of upside-down.
- **No Dead Card Padding or Generic 3-Box Templates:** Never default to sterile equal rectangular cards with `2px solid` borders on flat pale beige. Use real graphic poster techniques: **photo-masked monumental display typography** (`<clipPath>`), **BiRefNet transparent dish cutouts overlapping typography in 2.5D**, **hand-torn paper diagonal color-blocking** (`feDisplacementMap`), **45° risograph halftone bursts**, **visible woven paper fibers**, and **risograph ink-offset plates**.
- **No Em Dashes (`—`):** Avoid em dashes (`—`) in poster headlines, subheads, and hours—use crisp middots (`·`), slashes (`/`), or clean spatial separation instead.

---

## 4. Reference Example

- See [`../../examples/01-filipino-food-menu.html`](../../examples/01-filipino-food-menu.html) (preview: [`01-filipino-food-menu.png`](../../examples/previews/01-filipino-food-menu.png)) for a complete production food-menu poster demonstrating photo-masked monumental display typography, BiRefNet 2.5D dish cutouts, organic torn-paper color blocking, risograph halftones, and visible woven paper textures.
