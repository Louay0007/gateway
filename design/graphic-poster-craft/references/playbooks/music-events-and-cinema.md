# Playbook: Music, Concerts, Club Nights, and Cinema Posters

Use this playbook for **album releases, DJ/club nights, live gigs, music festivals, and film screenings**.

---

## 1. Visual Philosophy: Energy, Scale, and Distance Legibility

Event and music posters compete on crowded street walls and tiny social feeds. Push **aggressive scale contrast (4:1 to 6:1)**, dramatic lighting/vignettes, and unmistakable date/venue anchoring.

---

## 2. Sub-Domain Recipes

| Sub-Domain | Recommended Archetype | Font Pairing | Palette & Atmosphere |
| :--- | :--- | :--- | :--- |
| **Electronic / Experimental Album** | Zero-Image Three.js 3D PBR Sculpture tucked over giant backdrop type | `Syne` (800) + `IBM Plex Mono` | Obsidian `#08090D` / Frost White `#F5F7FA` / Cobalt `#3B82F6` & Magenta rim |
| **Independent Cinema / Noir Screening** | 2.5D Depth Sandwich (giant condensed type tucked behind hero silhouette/photo) | `Bebas Neue` or `Oswald` + `IBM Plex Mono` | Obsidian `#09090D` / Pure White / Crimson `#FF1E56` + projector beam & bokeh |
| **Indie Gig / Punk Concert** | Distorted Cut & Xerox Zine Collage | `Anton` or `Archivo Black` + `Space Mono` | Ink Black `#111111` / Newsprint `#F5F3EC` / Acid Lime `#D4FF00` |
| **Classical / Jazz / Symphony** | Swiss Asymmetric Modular Grid (Müller-Brockmann) | `Inter` or `DM Sans` (tight geometric) | High-contrast 2-color geometric rhythm + generous negative space |

---

## 3. Event Poster Essentials

- **Unmissable Logistics Block:** Group **Date, Time, Venue, and Admission/Price** into one tight, high-contrast lockup using `tabular-nums` so viewers don't hunt across four corners.
- **Tucked Backdrop Type:** When placing giant headlines (`z-index: 2`) behind a performer cutout or 3D sculpture (`z-index: 4`), verify that every letter remains instantly readable at 20% thumbnail scale.
- **Subtle Film Grain:** Apply `6%–8%` monochrome `<feTurbulence>` grain (`mix-blend-mode: overlay`) to unify dark gradients and prevent banding.

---

## 4. Reference Example

- See [`../../examples/03-pulse-live-tour.html`](../../examples/03-pulse-live-tour.html) (preview: [`03-pulse-live-tour.png`](../../examples/previews/03-pulse-live-tour.png)) for a zero-image pure-code electronic tour poster combining Three.js 3D liquid-chrome typography and sculpture, Canvas slit-scan light streaks, and a tight 4-city Swiss logistics block.
