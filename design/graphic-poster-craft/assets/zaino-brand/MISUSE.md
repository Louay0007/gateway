# Misuse

Each of these has shipped somewhere in a real project. They are listed in the
order they are most likely to happen.

## 1. The mark on a light surface, unseated

`zaino-curved-z-white.png` is **white on transparent**. On any light
background it disappears completely. This is the single most common bug with
this brand, and the reason `zaino-glyph.svg` defaults to `currentColor`.

✓ Use `zaino-glyph-black.svg` on light, or the black app icon.
✗ White glyph on white, or on a pale photo.

## 2. The wrong violet

See `USAGE.md`. `#A558FB` on white is 3.90:1 — it will look like a mistake to
anyone who checks contrast, because it is one.

## 3. Re-drawing the Z

The glyph is a specific brush gesture with asymmetric thick/thin weight. Do not:

- trace it into a geometric monogram;
- set a letter “Z” in Inter and call it the logo;
- add an outline, drop shadow, bevel, or gradient to it;
- rotate it. The stroke's angle is the mark; rotating changes the gesture.

## 4. Re-typing the wordmark

Setting “Zaino AI” live in a text field re-introduces kerning that the outlined
vector does not have, and it will render in whatever font that machine owns.
Use the SVG. If a system truly cannot take an SVG, use the PNG export.

## 5. Stretching

Lockups are generated at exact ratios. Never non-uniformly scale one to fit a
banner. Re-generate, or crop the surrounding layout instead.

## 6. The reversed lockup on light

`zaino-lockup-horizontal-white` on white is invisible by construction. Its name
is the instruction.

## 7. Grey “AI” on a coloured ground

The muted `#6B6B76` “AI” is tuned for white. On the violet app icon, on a photo,
or on any tinted panel, use the one-colour variant instead of hoping the grey
reads.

## 8. Wrong ground for the icon

`zaino-app-icon` is a black squircle. Placing it on a black panel erases its
edge. On dark surfaces use the glyph alone, or give the icon a hairline.

## 9. Old file names

`zaino-curved-z-white.png` and `zaino-logo.png` (1920², transparent) exist in
the product tree and are **legacy**. They are not in this pack. Do not pull
them into new work.
