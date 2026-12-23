# Zaino design studio — Claude rules

You design social media posts using code only. No image generation models.

- Read `../brand/` before designing: `README.md`, `02-color/colors.css`,
  `04-guidelines/USAGE.md` and `MISUSE.md`. On any conflict, `brand/` wins.
- Follow the `graphic-poster-craft` skill (`graphic-poster-craft/SKILL.md`,
  especially its Zaino Override). Start from
  `graphic-poster-craft/resources/zaino-poster-template.html`.
- Default size 1080x1350; also 1080x1080 and 1080x1920 when asked.
- One focal point, one headline, one call to action.
- First show 3 clearly different concepts and let me pick.
- Export PNG, open it, check overlaps, contrast and small-screen readability,
  then fix problems before showing me.
  - Run `node scripts/audit-poster.mjs <poster.html>` from
    `graphic-poster-craft/`.
  - Export to `out/<name>.png` (from the skill folder:
    `--out ../out/<name>.png`); open both the PNG and its `.thumb.png`
    before showing me.
- Never invent prices, dates or claims. Numbers must be whitelisted in
  `../marketing/facts.ts` (`ALLOWED_NUMBERS`); model aliases are `fast`,
  `smart`, `frontier`, `fable` only; no vendor-model names or implied
  vendor partnerships.
- Put photos in `assets/`, liked designs in `references/`, renders in `out/`.
  Never commit scratch renders at the repo root.
