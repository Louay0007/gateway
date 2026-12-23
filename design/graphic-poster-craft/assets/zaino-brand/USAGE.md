# Usage rules

## Clear space

Clear space is **half the mark's height**, measured on all four sides of any
lockup. Nothing — text, rules, image edges, other logos — enters that band.

```
┌──────────────────────────────┐
│            ↕ ½ mark          │
│   ↕  Z   Zaino AI   ↕        │
│            ↕                 │
└──────────────────────────────┘
```

In a lockup the glyph's height *is* the measure, so the rule stays constant
regardless of the wordmark size.

## Minimum sizes

Below these sizes the brush stroke's thin turns and the “AI” grey stop
resolving. Do not go under them.

| Asset | Minimum |
|---|---|
| `zaino-app-icon` | 24 px (favicon floor); 32 px preferred |
| `zaino-glyph` | 16 px |
| `zaino-lockup-horizontal` | 120 px wide |
| `zaino-lockup-stacked` | 96 px wide |
| `zaino-lockup-tagline` | 220 px wide — the tagline needs the room |
| `zaino-wordmark` | 88 px wide |

At the minimum, use the one-colour variant. Two-colour “AI” is a detail that
only earns its keep when there is enough pixel budget to see it.

## Choosing a variant

- **Light surface** → black mark, ink wordmark, muted “AI”.
- **Dark surface** → white mark, paper wordmark, `#B4B4BF` “AI”.
- **One accent moment** → violet mark. One per page, not one per section.
- **One colour only** (engraving, embroidery, fax, stamp, single-plate print)
  → `zaino-lockup-mono-*`. Never approximate the two-colour version by
  desaturating it; the greys come out muddy.
- **No room for a mark** → `zaino-wordmark`. Email signatures and any surface
  where images may be blocked.

## The accent, and its one trap

`#4922E5` and `#A558FB` are **not interchangeable**. Each is only legible on
one side:

| | on `#FFFFFF` | on `#050507` |
|---|---|---|
| `#4922E5` | 7.94:1 ✓ | 2.56:1 ✗ |
| `#A558FB` | 3.90:1 ✗ | 5.23:1 ✓ |

So: light surfaces get the deep violet, dark surfaces get the bright one.
`#A558FB` as body text on white fails WCAG AA — it may be a fill, a ring, or a
gradient, never a paragraph.

## Type

- Headlines and the wordmark are **Inter SemiBold (600)**.
- Body is 400; UI labels and buttons 500.
- Wordmark tracking is `-0.02em`. Do not re-track it to fill a box — resize.
- All-caps micro-labels get `+0.14em` tracking (the tagline lockup does this).
- Line length for body copy: 60–75 characters.

## Motion (if you animate the mark)

The stroke is hand-drawn, so motion should be a *draw-on*, not a scale-in.
Reveal along the stroke, 400–600 ms, `ease-out`. Never rotate, bounce, or
spin the mark. If the brand is reduced-motion, the mark simply appears.

## File handling

- Prefer SVG. PNGs are for surfaces that reject vectors (some email clients,
  some store listings).
- Never re-encode an SVG through a raster editor and call it a logo.
- Keep the `viewBox` intact; scale with `width`/`height` or CSS, not by
  rewriting coordinates.
