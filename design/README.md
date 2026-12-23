# Zaino design studio

The official graphic-design home for Zaino AI posters and campaign visuals.

- **Designer skill:** [`graphic-poster-craft/`](graphic-poster-craft/) — vendored
  from <https://github.com/jordan-chris191/graphic-poster-craft> (MIT), adapted
  with a binding Zaino override at the top of its `SKILL.md`. Linked as an
  agent skill at [`.agents/skills/graphic-poster-craft`](../.agents/skills/graphic-poster-craft)
  and into Claude Code at `~/.claude/skills/graphic-poster-craft`.
- **Studio rules:** [`CLAUDE.md`](CLAUDE.md) — the design-only rules Claude Code
  reads while working in this folder (code-only, 3 concepts first, export and
  inspect before showing, never invent claims).
- **Brand source of truth:** [`brand/`](../brand/) — the Zaino identity pack
  (mark, lockups, colour tokens, type, guidelines). The skill vendors snapshots
  under `graphic-poster-craft/assets/` so posters render standalone; on any
  conflict, `brand/` wins.
- **Facts gate:** [`marketing/facts.ts`](../marketing/facts.ts) — the only
  numbers, prices, and claims a poster may print.

## Quick start

Requirements: Node.js 22+ and a local Chrome/Edge/Chromium. Zero `npm install`.

```bash
cd design/graphic-poster-craft

# 1. Start from the Zaino template (1080x1350, dark ground, Inter, lockup)
cp resources/zaino-poster-template.html examples/my-poster.html

# 2. Replace eyebrow / headline / body / CTA. Keep copy under 75 words,
#    numbers tabular and whitelisted in marketing/facts.ts.

# 3. Audit (fonts, word count, scale ratio, collisions, WCAG contrast, CMYK)
node scripts/audit-poster.mjs examples/my-poster.html

# 4. Export 2x PNG + 20% glanceability thumbnail into the studio output
node scripts/export-poster.mjs examples/my-poster.html --out ../out/my-poster.png

# Optional: 4-format campaign pack (3:4, 9:16, 1:1, 16:9)
node scripts/export-campaign.mjs examples/my-poster.html --out-dir out/my-campaign/

# Optional, physical print only: 3mm bleed, crop marks, CMYK strip
node scripts/export-poster.mjs examples/my-poster.html --bleed
```

Ship criteria: audit clean (or every warning consciously accepted), thumbnail
reads in one glance, 10-point jury pass in `references/art-direction-and-critique.md`.

## Layout

```text
design/
├── CLAUDE.md                     # studio rules for Claude Code (read first)
├── README.md                     # this file (hub)
├── assets/                       # your photos / product shots
├── references/                   # designs you like (art-direction inputs)
├── out/                          # rendered posters (gitignored)
└── graphic-poster-craft/
    ├── SKILL.md                  # workflow + Zaino Override (read first)
    ├── references/               # upstream craft guides + playbooks
    ├── resources/
    │   ├── zaino-poster-template.html   # official Zaino starter (use this)
    │   └── poster-template.html         # generic upstream starter
    ├── scripts/                  # audit / export / campaign / reference tools
    ├── assets/
    │   ├── zaino-logo/           # all 18 lockups + glyphs + app icons (SVG)
    │   └── zaino-brand/          # colors.css/.json, USAGE.md, MISUSE.md
    └── examples/
        ├── zaino-launch-poster.html     # official Zaino reference build
        └── 01..04-*.html                # upstream showcase posters (non-Zaino)
```

## Zaino rules in one screen

Full binding version: the Zaino Override in
[`graphic-poster-craft/SKILL.md`](graphic-poster-craft/SKILL.md). Essentials:

- **Colour:** dark ground `#050507` by default, paper `#FFFFFF` on light.
  One violet, flipping by theme: `#A558FB` text on dark (5.23:1), `#4922E5`
  text on light (7.94:1). Wrong value on a ground fails AA. `#6D28D9` is
  decorative only.
- **Type:** Inter only. Headlines 600–800 tight (`-0.035em`), body 400,
  eyebrow 600 uppercase `+0.14em`. Monospace only for code/data.
- **Logo:** use the SVG files as-is. Dark ground → `zaino-lockup-horizontal-white`,
  light ground → `zaino-lockup-horizontal`. Clear space = half the mark height.
  Never retype, redraw, stretch, rotate, or shadow the brush Z.
- **Sizes:** `1080x1350` default (4:5 feed), plus `1080x1440`, `1080x1080`,
  `1080x1920`, `1200x630` (OG), `1920x1080`.
- **Copy:** headline 2–6 words, total under 75 words, zero em dashes, numbers
  only from `marketing/facts.ts` (model aliases `fast`/`smart`/`frontier`/
  `fable`), no vendor-model names, no implied vendor partnership.
- **Images:** real photography/product only, or pure-code heroes. No synthetic
  hero imagery. Protect negative space; cap props at 1–2.

## Keeping vendored copies in sync

After any change under `brand/`:

```bash
cp brand/01-logo/svg/*.svg design/graphic-poster-craft/assets/zaino-logo/
cp brand/02-color/colors.css brand/02-color/colors.json design/graphic-poster-craft/assets/zaino-brand/
cp brand/04-guidelines/USAGE.md brand/04-guidelines/MISUSE.md design/graphic-poster-craft/assets/zaino-brand/
```

To refresh the vendored skill from upstream, re-clone
`graphic-poster-craft` and re-apply the Zaino Override section, the Zaino
template, and `assets/zaino-*` (all local additions, easy to spot in `git status`).

## Output policy

Rendered PNGs are artifacts, not source. Export previews to
`examples/previews/` (tracked showcase renders) and campaign packs to `out/`
(gitignored). Never commit scratch renders at the repo root.
