# Graphic Poster Craft

An AI agent skill for designing, art-directing, coding, and exporting high-impact graphic posters with intentional design language, emotional resonance, disciplined visual hierarchy, expressive typography, and tactile surface craft.

> **Core Philosophy:** A poster is not a brochure or a webpage. Viewers decide whether to look in under one second—unite one dominant visual hook, one primary headline (2–6 words), and one clear call to action under a strict 50–75 word cap.

---

## Showcase

Every poster below is self-contained HTML/CSS/SVG built from the 2.5D Depth Sandwich architecture using real photography (zero synthetic images) and exported at 2× resolution with `scripts/export-poster.mjs`.

<table>
  <tr>
    <td align="center" width="50%">
      <a href="./examples/01-filipino-food-menu.html">
        <img src="./examples/previews/01-filipino-food-menu.png" alt="KUSINA — Filipino Heritage 3-Dish Food Menu Poster" width="100%" />
      </a>
      <br />
      <strong>01. Masked &amp; Risograph Food Menu (Filipino Heritage)</strong><br />
      <sub>Kusina Luna · Anton + Cormorant Garamond · Photo-masked display type, BiRefNet 2.5D cutouts, torn-paper split &amp; woven abaca paper textures</sub><br />
      <a href="./examples/01-filipino-food-menu.html">View HTML Source</a>
    </td>
    <td align="center" width="50%">
      <a href="./examples/02-monolith-architecture-exhibition.html">
        <img src="./examples/previews/02-monolith-architecture-exhibition.png" alt="MONOLITH — Brutalist Concrete & Fluted Glass Exhibition Poster" width="100%" />
      </a>
      <br />
      <strong>02. Fluted Glass &amp; Brutalist Architecture Exhibition</strong><br />
      <sub>Tokyo National Design Center · Space Grotesk + Instrument Serif + JetBrains Mono · Real Canvas cylindrical glass refraction, prism dispersion &amp; 2.5D concrete interlock</sub><br />
      <a href="./examples/02-monolith-architecture-exhibition.html">View HTML Source</a>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="./examples/03-pulse-live-tour.html">
        <img src="./examples/previews/03-pulse-live-tour.png" alt="PULSE — Zero-Image 3D Liquid-Chrome Electronic Tour Poster" width="100%" />
      </a>
      <br />
      <strong>03. Zero-Image 3D Liquid-Chrome Music Tour (Three.js)</strong><br />
      <sub>PULSE World Tour · Syne + JetBrains Mono · Procedural Three.js PBR torus sculpture, sculpted 3D title &amp; slit-scan kinetic backdrop</sub><br />
      <a href="./examples/03-pulse-live-tour.html">View HTML Source</a>
    </td>
    <td align="center" width="50%">
      <a href="./examples/04-m3-analog-camera-ad.html">
        <img src="./examples/previews/04-m3-analog-camera-ad.png" alt="M3 — Swiss Industrial Hardware Launch Poster" width="100%" />
      </a>
      <br />
      <strong>04. Swiss Industrial Hardware Launch Ad (Leica M3)</strong><br />
      <sub>Wetzlar Archive Edition · Space Grotesk + JetBrains Mono · BiRefNet studio cutout, 3-layer grounding &amp; precision schematic callouts</sub><br />
      <a href="./examples/04-m3-analog-camera-ad.html">View HTML Source</a>
    </td>
  </tr>
</table>

---

## Pure-Code Pipeline (Strictly No Synthetic Images)

1. **Multi-Photo Collage & Reference Mode** — Drop in a folder of real user photos (hero + insets):
   ```bash
   # Batch-prep hero BiRefNet cutout (via rembg), WCAG palette, and collage-manifest.json
   node scripts/prepare-collage.mjs path/to/photos/ --hero main.jpg

   # Or analyze a single reference image for CSS :root palette variables
   node scripts/analyze-reference.mjs path/to/reference.jpg --cutout
   ```
2. **Pure-Code Hero Mode (Zero Image Assets)** — Build sculptural editorial SVG graphics or studio-lit Three.js PBR 3D heroes (`RoomEnvironment` + `MeshPhysicalMaterial`) directly inside Layer 4 (see [references/pipeline-architecture.md](./references/pipeline-architecture.md)).

---

## What's Inside

```text
graphic-poster-craft/
├── SKILL.md                                # Main workflow, playbook router & pro critique audit
├── README.md                               # Project overview & poster showcase gallery
├── references/
│   ├── playbooks/                          # Domain-specific poster playbooks (progressive disclosure)
│   │   ├── kpop-zine-collage.md            # K-Pop, Y2K scrapbook & punk zine multi-photo collages
│   │   ├── food-and-beverage.md            # Ramen, cafes, fine dining & beverage posters
│   │   ├── commercial-ads-and-product.md   # Brand ads, hardware launches & service shops
│   │   ├── music-events-and-cinema.md      # Concerts, club nights, albums & film screenings
│   │   └── culture-and-exhibitions.md      # Galleries, museums, architecture & book talks
│   ├── art-direction-and-critique.md       # Visual metaphors, eye-path zones & 10-point senior jury scorecard
│   ├── color-and-grading.md                # OKLCH color harmony, film stock LUTs & CMYK spot-ink gamut rules
│   ├── collage-and-zine-fx.md              # Pure-code torn paper, smooth SDF outlines, halftones & Y2K FX
│   ├── styles-and-emotion.md               # 9 distinct poster styles & emotional mappings
│   ├── techniques-and-layout.md            # 2.5D Depth Sandwich, typography & export rules
│   ├── typography-and-font-selection.md    # Cultural font pairing, baseline grids, rag shaping & kinetic type
│   ├── textures-filters-lighting.md        # Paper stocks, riso, hot-foil, letterpress deboss & 3-layer shadows
│   ├── blur-and-distortion-fx.md           # Motion blur, radial lens aberration, Canvas fluted glass & slit-scan
│   ├── 3d-typography-craft.md              # Liquid-chrome reflection maps, per-letter 3D bevels & materials
│   ├── composition-and-print.md            # 8 archetypes, 60-30-10 color, bleed & campaign sizing
│   ├── code-recipes.md                     # CSS/SVG/Canvas tactile snippets, fonts & palettes
│   └── pipeline-architecture.md            # Reference-image & Three.js 3D PBR pipeline guide
├── resources/
│   └── poster-template.html                # 6-layer 2.5D starter artboard (1080×1440 / 1080×1920)
├── scripts/
│   ├── audit-poster.mjs                    # Automated Senior QA linter (contrast, collisions, scale, fonts, CMYK)
│   ├── export-poster.mjs                   # Zero-dependency 2× PNG, 20% thumbnail & --bleed pre-press exporter
│   ├── export-campaign.mjs                 # 1-command multi-format (3:4, 9:16, 1:1, 16:9) campaign exporter
│   ├── analyze-reference.mjs               # Zero-dependency palette extractor + optional rembg cutout
│   └── prepare-collage.mjs                 # Multi-photo batch cutout & collage-manifest.json builder
└── examples/
    ├── 01-filipino-food-menu.html               # Filipino culinary risograph & masking showcase
    ├── 02-monolith-architecture-exhibition.html # Brutalist concrete & fluted glass refraction showcase
    ├── 03-pulse-live-tour.html                  # Zero-image Three.js 3D liquid-chrome tour showcase
    ├── 04-m3-analog-camera-ad.html              # Swiss industrial hardware & schematic callouts showcase
    ├── assets/                                  # Real CC Wikimedia photography & BiRefNet cutouts
    └── previews/                                # Rendered 2× showcase PNGs
```

---

## Installation

### Global (Available in All Projects)
Clone or copy this folder into your global Antigravity skills directory:

```bash
# macOS / Linux
git clone https://github.com/jordan-chris191/graphic-poster-craft.git ~/.gemini/config/skills/graphic-poster-craft

# Windows (PowerShell)
git clone https://github.com/jordan-chris191/graphic-poster-craft.git "$env:USERPROFILE\.gemini\config\skills\graphic-poster-craft"
```

### Project-Specific (Workspace)
Place the folder inside `.agents/skills/graphic-poster-craft` at the root of your repository.

---

## Automated QA, Pre-Press Print & Campaign CLI

All scripts require **Node.js 22+** and local **Chrome, Edge, or Chromium** (zero `npm install` needed):

```bash
# 1. Automated Senior QA Audit (fonts, images, word count, scale ratio, collisions, rendered WCAG contrast, CMYK spot-ink warnings)
node scripts/audit-poster.mjs examples/01-filipino-food-menu.html

# 2. Export 2160×2880 (2×) PNG + 20% Glanceability Thumbnail
node scripts/export-poster.mjs examples/01-filipino-food-menu.html

# 3. Export Pre-Press Print Sheet (3mm bleed, corner crop marks, registration targets & CMYK calibration strip)
node scripts/export-poster.mjs examples/04-m3-analog-camera-ad.html --bleed

# 4. Export 4-Format Multi-Aspect Campaign Suite (3:4 feed, 9:16 story, 1:1 square, 16:9 banner)
node scripts/export-campaign.mjs examples/03-pulse-live-tour.html --out-dir out/pulse-campaign/
```

---

## License

MIT
