#!/usr/bin/env python3
"""Generate every Zaino AI identity asset from the source mark.

Source of truth: portal/public/logo/zaino-icon.svg — a two-path SVG holding
a #15110F squircle ground and a #FDFEFE brush-script glyph. All variants
derive from those two paths, so re-running this after a design change cannot
drift from the product.

    python3 brand/tools/build.py

The wordmark is outlined from Inter SemiBold (SIL OFL) into vector paths, so
no lockup depends on a font being installed where it is rendered.
"""
import math
import re
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
BRAND = HERE.parent
REPO = BRAND.parent
SRC_SVG = REPO / "portal/public/logo/zaino-icon.svg"
FONT_PATH = Path.home() / "Library/Fonts/Inter-SemiBold.ttf"

# ── Brand constants, measured from the product ──────────────────────────
INK = "#0A0A0B"          # brand black — --mkt-ink
PAPER = "#FFFFFF"
VIOLET = "#4922E5"       # --mkt-accent, 7.94:1 on white
VIOLET_GLOW = "#A558FB"  # --mkt-accent-glow, decorative only
MUTED = "#6B6B76"        # the "AI" half — --mkt-faint
MUTED_ON_DARK = "#B4B4BF"

# ── Source paths ────────────────────────────────────────────────────────
src = SRC_SVG.read_text()
paths = {}
for p in re.findall(r"<path[^>]*?/>", src, re.S):
    paths[re.search(r'fill="(#[0-9A-Fa-f]{6})"', p).group(1)] = re.search(
        r'd="([^"]+)"', p, re.S).group(1)
GLYPH_D = paths["#FDFEFE"]

# The glyph is authored on a 1920 grid but fills only ~1302x1317 of it, so
# standalone marks crop to its bbox.
GB = (309.86, 321.41, 1611.66, 1638.91)
GW, GH = GB[2] - GB[0], GB[3] - GB[1]

# ── Font metrics ────────────────────────────────────────────────────────
font = TTFont(FONT_PATH)
UPM = font["head"].unitsPerEm
CMAP = font.getBestCmap()
GLYPHSET = font.getGlyphSet()
HMTX = font["hmtx"]


def _cap_height(size):
    bp = BoundsPen(GLYPHSET)
    GLYPHSET[CMAP[ord("Z")]].draw(bp)
    return (-bp.bounds[3]) * (size / UPM)


def _run(text, size):
    """Outlined path for one run of text, plus its advance width."""
    scale = size / UPM
    parts, cursor = [], 0.0
    for ch in text:
        gname = CMAP[ord(ch)]
        pen = SVGPathPen(GLYPHSET)
        GLYPHSET[gname].draw(TransformPen(pen, Transform(scale, 0, 0, -scale, cursor, 0)))
        d = pen.getCommands()
        if d:
            parts.append(d)
        cursor += HMTX[gname][0] * scale
    return " ".join(parts), cursor


def svg(w, h, body, title):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
        f'viewBox="0 0 {w} {h}" role="img" aria-label="{title}">\n'
        f'  <title>{title}</title>\n{body}\n</svg>\n'
    )


def write(rel, content):
    out = BRAND / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(content)


def squircle(size=1920, pad=48, radius=390):
    """Rounded-square ground, matched to the shipped app icon's curvature."""
    x0 = y0 = pad
    x1 = size - pad
    r = radius
    k = r * 0.42
    return (
        f"M{x0 + r},{y0} H{x1 - r} "
        f"C{x1 - k:.1f},{y0} {x1},{y0 + k:.1f} {x1},{y0 + r} "
        f"V{size - pad - r} "
        f"C{x1},{size - pad - k:.1f} {x1 - k:.1f},{size - pad} {x1 - r},{size - pad} "
        f"H{x0 + r} "
        f"C{x0 + k:.1f},{size - pad} {x0},{size - pad - k:.1f} {x0},{size - pad - r} "
        f"V{y0 + r} "
        f"C{x0},{y0 + k:.1f} {x0 + k:.1f},{y0} {x0 + r},{y0} Z"
    )


def glyph(fill, x=0.0, y=0.0, scale=1.0):
    """The mark, positioned in the caller's coordinate space."""
    tx = x - GB[0] * scale
    ty = y - GB[1] * scale
    return (f'  <g transform="translate({tx:.3f},{ty:.3f}) scale({scale:.6f})">\n'
            f'    <path fill="{fill}" fill-rule="evenodd" d="{GLYPH_D}"/>\n  </g>')


def wordmark_with_ai(size, ink, accent, x=0.0, baseline=0.0):
    """'Zaino AI' with the second word toned — the product's own treatment."""
    d_main, w_main = _run("Zaino ", size)
    d_ai, _ = _run("AI", size)
    return (
        f'  <g transform="translate({x:.2f},{baseline:.2f})">\n'
        f'    <path fill="{ink}" d="{d_main}"/>\n'
        f'    <g transform="translate({w_main:.2f},0)"><path fill="{accent}" d="{d_ai}"/></g>\n'
        f'  </g>',
        w_main + _run("AI", size)[1],
    )


MARK_W, MARK_H = round(GW), round(GH)

# ═══════════════════════════════════════════════════════════════════════
# 1. MARK
# ═══════════════════════════════════════════════════════════════════════
for name, fill, title in [
    ("zaino-glyph", "currentColor", "Zaino AI glyph"),
    ("zaino-glyph-black", INK, "Zaino AI glyph, black"),
    ("zaino-glyph-white", PAPER, "Zaino AI glyph, white"),
    ("zaino-glyph-violet", VIOLET, "Zaino AI glyph, violet"),
]:
    body = (f'  <path fill="{fill}" fill-rule="evenodd" d="{GLYPH_D}" '
            f'transform="translate({-GB[0]:.2f},{-GB[1]:.2f})"/>')
    write(f"01-logo/svg/{name}.svg", svg(MARK_W, MARK_H, body, title))

# ═══════════════════════════════════════════════════════════════════════
# 2. APP ICON — squircle ground, glyph at the product's 62% weight
# ═══════════════════════════════════════════════════════════════════════
ICON_SCALE = 0.62
gx = (1920 - GW * ICON_SCALE) / 2
gy = (1920 - GH * ICON_SCALE) / 2

write("01-logo/svg/zaino-app-icon.svg", svg(
    1920, 1920,
    f'  <path fill="{INK}" d="{squircle()}"/>\n' + glyph(PAPER, gx, gy, ICON_SCALE),
    "Zaino AI app icon"))

write("01-logo/svg/zaino-app-icon-light.svg", svg(
    1920, 1920,
    f'  <path fill="{PAPER}" d="{squircle()}"/>\n'
    f'  <path fill="none" stroke="#E7E7EA" stroke-width="10" d="{squircle()}"/>\n'
    + glyph(INK, gx, gy, ICON_SCALE),
    "Zaino AI app icon, light"))

write("01-logo/svg/zaino-app-icon-violet.svg", svg(
    1920, 1920,
    f'  <path fill="{VIOLET}" d="{squircle()}"/>\n' + glyph(PAPER, gx, gy, ICON_SCALE),
    "Zaino AI app icon, violet"))

# ═══════════════════════════════════════════════════════════════════════
# 3. LOCKUPS
# ═══════════════════════════════════════════════════════════════════════
MARK_CAP_RATIO = 1.74


# The product's own `Logo` seats the glyph at 1.74x the wordmark's cap height
# (a 20px glyph beside 16px text). Lockups keep that ratio so site, deck and
# app icon read as one identity.

def _run_ink(text, size):
    """Outlined run measured by INK bounds, not by advance width.

    The flip transform puts the ascender at negative Y, so a run's visual
    top is -bounds[1]; advance width overshoots the last glyph by its side
    bearing. Everything below positions from these ink bounds, which is the
    only way a lockup stops clipping.
    """
    scale = size / UPM
    parts, cursor = [], 0.0
    bp = BoundsPen(GLYPHSET)
    for ch in text:
        gname = CMAP[ord(ch)]
        pen = SVGPathPen(GLYPHSET)
        GLYPHSET[gname].draw(TransformPen(pen, Transform(scale, 0, 0, -scale, cursor, 0)))
        d = pen.getCommands()
        if d:
            parts.append((d, cursor))
        GLYPHSET[gname].draw(TransformPen(bp, Transform(scale, 0, 0, -scale, cursor, 0)))
        cursor += HMTX[gname][0] * scale
    return parts, bp.bounds


def wordmark_ink(size, ink, accent, x, top):
    """'Zaino AI' with the second word toned, placed by ink bounds.

    `top` is the y of the run's visual cap top. Returns (markup, ink bounds).
    """
    main, b1 = _run_ink("Zaino ", size)
    ai, b2 = _run_ink("AI", size)
    off = x - b1[0]
    dy = top - b1[1]  # run's ink top sits at y = b1[1] (negative)
    left = x
    right = max(b[2] for b in (b1, b2)) + off
    body = [f'  <g transform="translate(0,{dy:.2f})">']
    body.append(f'    <g transform="translate({off:.2f},0)">')
    for d, _ in main:
        body.append(f'      <path fill="{ink}" d="{d}"/>')
    body.append('    </g>')
    ai_off = off + (b1[2] - b1[0]) + size * 0.16
    body.append(f'    <g transform="translate({ai_off:.2f},0)">')
    for d, _ in ai:
        body.append(f'      <path fill="{accent}" d="{d}"/>')
    body.append('    </g>')
    body.append('  </g>')
    ai_width = b2[2] - b2[0]
    zbp = BoundsPen(GLYPHSET)
    GLYPHSET[CMAP[ord("Z")]].draw(TransformPen(zbp, Transform(size / UPM, 0, 0, -size / UPM, 0, 0)))
    return "\n".join(body), left, ai_off + ai_width, -zbp.bounds[1]


def lockup_horizontal(name, mark_fill, ink, accent, title):
    mark_h = 640.0
    size = int(round((mark_h / MARK_CAP_RATIO) / 0.727))
    mark_w = mark_h * (GW / GH)
    pad = mark_h * 0.16
    gap = mark_h * 0.26

    _, left, right, cap = wordmark_ink(size, ink, accent, 0, 0)
    text_w = right - left
    text_x = pad + mark_w + gap
    total_w = round(text_x + text_w + pad)
    total_h = round(pad * 2 + mark_h)
    text_top = pad + (mark_h - cap) / 2

    markup, _, _, _ = wordmark_ink(size, ink, accent, text_x, text_top)
    body = glyph(mark_fill, pad, pad, mark_h / GH) + "\n" + markup
    write(f"01-logo/svg/{name}.svg", svg(total_w, total_h, body, title))


def lockup_stacked(name, mark_fill, ink, accent, title):
    mark_h = 520.0
    size = int(round((mark_h / MARK_CAP_RATIO) / 0.727))
    mark_w = mark_h * (GW / GH)
    pad = mark_h * 0.16
    gap = mark_h * 0.22

    _, left, right, cap = wordmark_ink(size, ink, accent, 0, 0)
    text_w = right - left
    content_w = max(mark_w, text_w)
    total_w = round(content_w + pad * 2)
    total_h = round(pad * 2 + mark_h + gap + cap)

    mark_x = (total_w - mark_w) / 2
    text_x = (total_w - text_w) / 2
    text_top = pad + mark_h + gap

    markup, _, _, _ = wordmark_ink(size, ink, accent, text_x, text_top)
    body = glyph(mark_fill, mark_x, pad, mark_h / GH) + "\n" + markup
    write(f"01-logo/svg/{name}.svg", svg(total_w, total_h, body, title))


def lockup_tagline(name, mark_fill, ink, accent, tagline, title):
    """Horizontal lockup with a wide-tracked tagline beneath the wordmark."""
    mark_h = 560.0
    size = int(round((mark_h / MARK_CAP_RATIO) / 0.727))
    tag_size = int(round(size * 0.285))
    mark_w = mark_h * (GW / GH)
    pad = mark_h * 0.16
    gap = mark_h * 0.26

    _, left, right, cap = wordmark_ink(size, ink, accent, 0, 0)
    text_w = right - left

    scale = tag_size / UPM
    track = tag_size * 0.14
    parts, cursor = [], 0.0
    bp = BoundsPen(GLYPHSET)
    for ch in tagline.upper():
        gname = CMAP.get(ord(ch))
        if not gname:
            cursor += track
            continue
        pen = SVGPathPen(GLYPHSET)
        GLYPHSET[gname].draw(TransformPen(pen, Transform(scale, 0, 0, -scale, cursor, 0)))
        d = pen.getCommands()
        if d:
            parts.append(d)
        GLYPHSET[gname].draw(TransformPen(bp, Transform(scale, 0, 0, -scale, cursor, 0)))
        cursor += HMTX[gname][0] * scale + track
    tag_w = bp.bounds[2] - bp.bounds[0]
    tag_h = -bp.bounds[1]

    block_w = max(text_w, tag_w)
    text_x = pad + mark_w + gap
    total_w = round(text_x + block_w + pad)
    total_h = round(pad * 2 + mark_h)
    text_top = pad + (mark_h - cap) / 2
    tag_top = text_top + cap + tag_size * 0.30

    word, _, _, _ = wordmark_ink(size, ink, accent, text_x, text_top)
    body = (
        glyph(mark_fill, pad, pad, mark_h / GH) + "\n" + word + "\n" +
        f'  <g transform="translate({text_x:.2f},{tag_top - bp.bounds[1]:.2f})">' +
        "".join(f'<path fill="{accent}" d="{d}"/>' for d in parts) + "</g>"
    )
    write(f"01-logo/svg/{name}.svg", svg(total_w, total_h, body, title))


lockup_horizontal("zaino-lockup-horizontal", INK, INK, MUTED,
                  "Zaino AI lockup, horizontal")
lockup_horizontal("zaino-lockup-horizontal-white", PAPER, PAPER, MUTED_ON_DARK,
                  "Zaino AI lockup, horizontal, reversed")
lockup_horizontal("zaino-lockup-horizontal-violet", VIOLET, INK, VIOLET,
                  "Zaino AI lockup, horizontal, violet mark")
lockup_stacked("zaino-lockup-stacked", INK, INK, MUTED, "Zaino AI lockup, stacked")
lockup_stacked("zaino-lockup-stacked-white", PAPER, PAPER, MUTED_ON_DARK,
               "Zaino AI lockup, stacked, reversed")
lockup_tagline("zaino-lockup-tagline", INK, INK, VIOLET, "One gateway. Every model.",
               "Zaino AI lockup with tagline")
print("wrote mark, app icon, lockups")


# ═══════════════════════════════════════════════════════════════════════
# 4. WORDMARK ONLY — for footers, emails, contexts with no room for a mark
# ═══════════════════════════════════════════════════════════════════════
def wordmark_only(name, ink, accent, title, size=400):
    markup, left, right, cap = wordmark_ink(size, ink, accent, 0, 0)
    pad = size * 0.14
    w = round(right - left + pad * 2)
    h = round(cap + pad * 2)
    body = f'  <g transform="translate({pad - left:.2f},{pad:.2f})">\n{markup}\n  </g>'
    write(f"01-logo/svg/{name}.svg", svg(w, h, body, title))


wordmark_only("zaino-wordmark", INK, MUTED, "Zaino AI wordmark")
wordmark_only("zaino-wordmark-white", PAPER, MUTED_ON_DARK,
              "Zaino AI wordmark, reversed")
wordmark_only("zaino-wordmark-black", INK, INK, "Zaino AI wordmark, one colour")

# ═══════════════════════════════════════════════════════════════════════
# 5. ONE-COLOUR LOCKUPS — engraving, embroidery, single-plate print
# ═══════════════════════════════════════════════════════════════════════
def one_colour_horizontal(name, fill, title):
    mark_h = 640.0
    size = int(round((mark_h / MARK_CAP_RATIO) / 0.727))
    mark_w = mark_h * (GW / GH)
    pad = mark_h * 0.16
    gap = mark_h * 0.26
    _, left, right, cap = wordmark_ink(size, fill, fill, 0, 0)
    text_w = right - left
    text_x = pad + mark_w + gap
    total_w = round(text_x + text_w + pad)
    total_h = round(pad * 2 + mark_h)
    markup, _, _, _ = wordmark_ink(size, fill, fill, text_x, pad + (mark_h - cap) / 2)
    write(f"01-logo/svg/{name}.svg", svg(
        total_w, total_h, glyph(fill, pad, pad, mark_h / GH) + "\n" + markup, title))


one_colour_horizontal("zaino-lockup-mono-black", INK, "Zaino AI lockup, one colour, black")
one_colour_horizontal("zaino-lockup-mono-white", PAPER, "Zaino AI lockup, one colour, white")

# ═══════════════════════════════════════════════════════════════════════
# 6. SOCIAL / AVATAR — the glyph fills the frame, no squircle
# ═══════════════════════════════════════════════════════════════════════
def avatar(name, bg, fill, title, inset=0.24):
    """Square avatar for X/GitHub/Slack where a squircle would be redundant."""
    s = 1024
    glyph_h = s * (1 - inset * 2)
    gw = glyph_h * (GW / GH)
    write(f"05-social/svg/{name}.svg", svg(
        s, s,
        f'  <rect width="{s}" height="{s}" fill="{bg}"/>\n' +
        glyph(fill, (s - gw) / 2, s * inset, glyph_h / GH),
        title))


avatar("zaino-avatar-dark", "#050507", PAPER, "Zaino AI avatar, dark")
avatar("zaino-avatar-violet", VIOLET, PAPER, "Zaino AI avatar, violet")
avatar("zaino-avatar-light", PAPER, INK, "Zaino AI avatar, light")

print("wrote wordmarks, one-colour lockups, avatars")


# ═══════════════════════════════════════════════════════════════════════
# 7. SPECIMENS — colour and type sheets, generated so they cannot go stale
# ═══════════════════════════════════════════════════════════════════════
def _label(text, size=28, fill="#6B6B76", track=0.0):
    scale = size / UPM
    parts, cursor = [], 0.0
    bp = BoundsPen(GLYPHSET)
    for ch in text:
        gname = CMAP.get(ord(ch))
        if not gname:
            cursor += track + size * 0.3
            continue
        pen = SVGPathPen(GLYPHSET)
        GLYPHSET[gname].draw(TransformPen(pen, Transform(scale, 0, 0, -scale, cursor, 0)))
        d = pen.getCommands()
        if d:
            parts.append(d)
        GLYPHSET[gname].draw(TransformPen(bp, Transform(scale, 0, 0, -scale, cursor, 0)))
        cursor += HMTX[gname][0] * scale + track
    return " ".join(parts), cursor, bp.bounds


def colour_sheet():
    """One page showing the palette as swatches with names and hexes."""
    W = 1400
    groups = [
        ("Core neutrals", [
            ("Ink", "#0A0A0A", "19.79:1 on white"),
            ("Paper", "#FFFFFF", "20.7:1 on black"),
            ("Canvas", "#050507", "footer / OG ground"),
            ("Surface", "#FAF9FB", "--mkt-surface"),
            ("Surface dark", "#0B0714", "--mkt-surface, dark"),
        ]),
        ("Accent", [
            ("Accent", "#4922E5", "7.94:1 on white"),
            ("Accent dark", "#A558FB", "5.23:1 on black"),
            ("Accent deep", "#6D28D9", "gradient end"),
        ]),
        ("Body copy", [
            ("Body", "#3F3F46", "10.44:1"),
            ("Muted", "#52525B", "7.73:1"),
            ("Faint", "#6B6B76", "5.26:1"),
        ]),
        ("Status", [
            ("Success", "#00A45C", "healthy / included"),
            ("Warning", "#E68D00", "attention"),
            ("Danger", "#CE0000", "destructive"),
        ]),
    ]

    y = 150
    parts, heights = [], []
    SW, SH = 200, 108
    GAP = 26
    for title, swatches in groups:
        t, tw, _ = _label(title, 26, "#6B6B76", 4)
        parts.append(f'<g transform="translate(70,{y})"><path fill="#6B6B76" d="{t}"/></g>')
        y += 40
        x = 70
        for name, hexv, note in swatches:
            stroke = ' stroke="#D9D9DE" stroke-width="2"' if hexv.upper() == "#FFFFFF" else ""
            parts.append(f'<rect x="{x}" y="{y}" width="{SW}" height="{SH}" rx="18" fill="{hexv}"{stroke}/>')
            n, nw, _ = _label(name, 24, "#0A0A0A")
            parts.append(f'<g transform="translate({x},{y + SH + 34})"><path fill="#0A0A0A" d="{n}"/></g>')
            h, hw, _ = _label(hexv, 21, "#6B6B76")
            parts.append(f'<g transform="translate({x},{y + SH + 64})"><path fill="#6B6B76" d="{h}"/></g>')
            x += SW + GAP
        y += SH + 116

    H = y + 10
    body = ('  <rect width="100%" height="100%" fill="#FFFFFF"/>' + chr(10)
            + chr(10).join("  " + p for p in parts))
    write("02-color/colour-sheet.svg", svg(W, H, body, "Zaino AI colour sheet"))


def type_sheet():
    """One page: weights, sizes and the type scale in use."""
    W, H = 1400, 1080
    parts = ['  <rect width="100%" height="100%" fill="#FFFFFF"/>']
    y = 130

    def put(text, size, fill, track=0.0, x=70):
        nonlocal y
        d, w, b = _label(text, size, fill, track)
        parts.append(f'<g transform="translate({x},{y + size * 0.74:.2f})">'
                     f'<path fill="{fill}" d="{d}"/></g>')
        y += size * 1.55

    # Weight and family statement first — the wordmark's own setting.
    put("Zaino AI", 104, "#0A0A0A")
    lab, lw, lb = _label("INTER SEMIBOLD · WORDMARK AND DISPLAY", 18, "#6B6B76", 2.6)
    parts.append(f'<g transform="translate(70,{y})"><path fill="#6B6B76" d="{lab}"/></g>')
    y += 76

    rows = [
        ("HEADING 1", "One gateway. Every model.", 54),
        ("HEADING 2", "Stop juggling API keys", 40),
        ("HEADING 3", "Per-key budgets and spend logs", 30),
        ("BODY", "Route Claude, GPT and Gemini through one endpoint.", 24),
    ]
    for name, sample, size in rows:
        lab, lw, lb = _label(name, 18, "#6B6B76", 2.6)
        parts.append(f'<g transform="translate(70,{y})"><path fill="#6B6B76" d="{lab}"/></g>')
        y += 30
        d, w, b = _label(sample, size, "#0A0A0A")
        parts.append(f'<g transform="translate(70,{y + size * 0.74:.2f})"><path fill="#0A0A0A" d="{d}"/></g>')
        y += size * 1.12 + 42

    # Monospace is the fallback stack the product actually declares.
    lab, lw, lb = _label("MONOSPACE · CODE AND ENDPOINTS", 18, "#6B6B76", 2.6)
    parts.append(f'<g transform="translate(70,{y})"><path fill="#6B6B76" d="{lab}"/></g>')
    y += 40
    mono = (f'  <g transform="translate(70,{y + 10})"><text x="0" y="0" '
            'font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="22" '
            'fill="#0A0A0A">curl https://api.zaino.ai/v1/messages</text></g>')
    parts.append(mono)
    body = chr(10).join("  " + p for p in parts)
    write("03-typography/type-sheet.svg", svg(W, H, body, "Zaino AI typography sheet"))


colour_sheet()
type_sheet()
print("wrote colour and type specimens")


# ═══════════════════════════════════════════════════════════════════════
# 8. CHEATSHEET — one page with every asset, its name, and its use
# ═══════════════════════════════════════════════════════════════════════
def cheatsheet():
    W = 1600
    parts = ['  <rect width="100%" height="100%" fill="#FFFFFF"/>']
    y = 110

    def heading(text, size=34):
        nonlocal y
        d, _, b = _label(text, size, "#0A0A0A")
        parts.append(f'<g transform="translate(90,{y + size * 0.74:.2f})"><path fill="#0A0A0A" d="{d}"/></g>')
        y += size * 1.74

    def note(text, size=20, color="#6B6B76"):
        nonlocal y
        d, _, b = _label(text, size, color, 1.4)
        parts.append(f'<g transform="translate(90,{y + size * 0.74:.2f})"><path fill="{color}" d="{d}"/></g>')
        y += size * 1.9

    def lockup_row(label, mark_fill, ink, accent, box=None):
        """Draw one lockup at display size, using the real generated geometry."""
        nonlocal y
        mark_h = 132.0
        size = int(round((mark_h / MARK_CAP_RATIO) / 0.727))
        mark_w = mark_h * (GW / GH)
        _, left, right, cap = wordmark_ink(size, ink, accent, 0, 0)
        text_w = right - left
        gap = mark_h * 0.26
        total_w = mark_w + gap + text_w

        if box:
            parts.append(f'<rect x="90" y="{y}" width="{total_w + 60:.0f}" height="{mark_h + 40:.0f}" rx="16" fill="{box}"/>')
        x0 = 90 + (30 if box else 0)
        top = y + (20 if box else 0)
        parts.append(glyph(mark_fill, x0, top, mark_h / GH))
        markup, _, _, _ = wordmark_ink(size, ink, accent, x0 + mark_w + gap,
                                       top + (mark_h - cap) / 2)
        parts.append(markup)
        # caption to the right of the box, on the page ground
        cd, cw, cb = _label(label, 20, "#6B6B76", 0.4)
        parts.append(f'<g transform="translate({x0 + total_w + 56:.0f},{top + mark_h / 2 + 8:.0f})">'
                     f'<path fill="#6B6B76" d="{cd}"/></g>')
        y = top + mark_h + 56

    # ── The mark ───────────────────────────────────────────────────────
    heading("The mark", 30)
    note("01-logo/svg  ·  the glyph alone, cropped to its ink bounds")

    def mark_tile(x, label, draw):
        """One 150px tile with a caption centred beneath it, never colliding."""
        nonlocal y
        TILE = 150
        draw(x, y, TILE)
        d, dw, _ = _label(label, 18, "#6B6B76", 0.3)
        parts.append(f'<g transform="translate({x + (TILE - dw) / 2:.0f},{y + TILE + 34})">'
                     f'<path fill="#6B6B76" d="{d}"/></g>')
        return x + TILE + 56

    x = 90
    # bare glyph on the page ground
    x = mark_tile(x, "glyph · currentColor",
                  lambda tx, ty, t: parts.append(glyph(INK, tx, ty, t / GH)))
    # reversed glyph on black
    def reversed_tile(tx, ty, t):
        parts.append(f'<rect x="{tx}" y="{ty}" width="{t}" height="{t}" rx="16" fill="#050507"/>')
        w2 = t * 0.74
        h2 = w2 * (GH / GW)
        parts.append(glyph(PAPER, tx + (t - w2) / 2, ty + (t - h2) / 2, h2 / GH))
    x = mark_tile(x, "reversed",
                  reversed_tile)
    # app icon: squircle + glyph, scaled into the tile
    def app_tile(tx, ty, t):
        k = t / 1300
        parts.append(f'<g transform="translate({tx},{ty}) scale({k:.5f})">'
                     f'<path fill="{INK}" d="{squircle()}"/>' +
                     glyph(PAPER, (1920 - GW * ICON_SCALE) / 2,
                           (1920 - GH * ICON_SCALE) / 2, ICON_SCALE) + '</g>')
    mark_tile(x, "app icon", app_tile)
    y += 150 + 96

    # ── Lockups ────────────────────────────────────────────────────────
    heading("Lockups", 30)
    note("Generated at one ratio: glyph = 1.74x cap height, gap = 0.26x mark")
    lockup_row("horizontal — light surfaces", INK, INK, MUTED)
    lockup_row("horizontal — reversed", PAPER, PAPER, MUTED_ON_DARK, box="#050507")
    lockup_row("horizontal — one accent", VIOLET, INK, VIOLET)
    lockup_row("one colour — print, engraving", INK, INK, INK)

    # ── Tagline + stacked ──────────────────────────────────────────────
    heading("Lockups, cont.", 30)
    note("tagline for marketing  ·  stacked for square formats")
    # tagline lockup drawn from real geometry
    mark_h = 120.0
    size = int(round((mark_h / MARK_CAP_RATIO) / 0.727))
    mark_w = mark_h * (GW / GH)
    _, left, right, cap = wordmark_ink(size, INK, VIOLET, 0, 0)
    text_w = right - left
    tag_size = int(round(size * 0.285))
    track = tag_size * 0.14
    tparts, cursor = [], 0.0
    for ch in "ONE GATEWAY. EVERY MODEL.":
        gname = CMAP.get(ord(ch))
        if not gname:
            cursor += track
            continue
        pen = SVGPathPen(GLYPHSET)
        GLYPHSET[gname].draw(TransformPen(pen, Transform(tag_size / UPM, 0, 0, -tag_size / UPM, cursor, 0)))
        d = pen.getCommands()
        if d:
            tparts.append(d)
        cursor += HMTX[gname][0] * (tag_size / UPM) + track
    gap = mark_h * 0.26
    tx = 90 + mark_w + gap
    parts.append(glyph(INK, 90, y, mark_h / GH))
    markup, _, _, _ = wordmark_ink(size, INK, VIOLET, tx, y)
    parts.append(markup)
    parts.append(f'<g transform="translate({tx:.0f},{y + cap + tag_size * 1.25:.0f})">' +
                 "".join(f'<path fill="{VIOLET}" d="{d}"/>' for d in tparts) + '</g>')
    td, tw, tb = _label("tagline — the promise, beside the name", 20, "#6B6B76", 0.4)
    parts.append(f'<g transform="translate({tx + text_w + 56:.0f},{y + mark_h / 2:.0f})">'
                 f'<path fill="#6B6B76" d="{td}"/></g>')
    y += mark_h + 108

    # stacked: mark over wordmark, both centred on one axis
    sh = 116.0
    ssize = int(round((sh / MARK_CAP_RATIO) / 0.727))
    sw = sh * (GW / GH)
    _, l2, r2, scap = wordmark_ink(ssize, INK, MUTED, 0, 0)
    stw = r2 - l2
    axis = 90 + stw / 2
    parts.append(glyph(INK, axis - sw / 2, y, sh / GH))
    smark, _, _, _ = wordmark_ink(ssize, INK, MUTED, axis - stw / 2, y + sh + 16)
    parts.append(smark)
    sd, _, _ = _label("stacked — square formats, merch, covers", 20, "#6B6B76", 0.4)
    parts.append(f'<g transform="translate({90 + stw + 64:.0f},{y + sh / 2:.0f})"><path fill="#6B6B76" d="{sd}"/></g>')
    y += sh + scap + 104

    # ── Avatars ────────────────────────────────────────────────────────
    heading("Avatars", 30)
    note("05-social/svg  ·  X, GitHub, Slack, npm")
    for i, (bg, fillv) in enumerate([("#050507", PAPER), (VIOLET, PAPER), (PAPER, INK)]):
        ax = 90 + i * 210
        stroke = ' stroke="#E5E5E5" stroke-width="2"' if bg == PAPER else ""
        parts.append(f'<rect x="{ax}" y="{y}" width="170" height="170" fill="{bg}"{stroke}/>')
        ah = 170 * 0.52
        aw = ah * (GW / GH)
        parts.append(glyph(fillv, ax + (170 - aw) / 2, y + (170 - ah) / 2, ah / GH))
    y += 210

    # ── Colour ─────────────────────────────────────────────────────────
    heading("Colour", 30)
    note("Near-black and white do the work; one chromatic colour, and it flips by theme")
    y += 4
    for i, (hexv, nm, use) in enumerate([
        ("#0A0A0A", "Ink", "text on light"),
        ("#050507", "Canvas", "footer, OG"),
        ("#4922E5", "Accent", "on white only"),
        ("#A558FB", "Glow", "on black only"),
        ("#6B6B76", "Muted", "secondary text"),
        ("#FFFFFF", "Paper", "ground on light"),
    ]):
        x = 90 + i * 230
        stroke = ' stroke="#E5E5E5" stroke-width="2"' if hexv == "#FFFFFF" else ""
        parts.append(f'<rect x="{x}" y="{y}" width="186" height="104" rx="14" fill="{hexv}"{stroke}/>')
        d, _, _ = _label(nm, 19, "#0A0A0A", 0.4)
        parts.append(f'<g transform="translate({x},{y + 136})"><path fill="#0A0A0A" d="{d}"/></g>')
        d2, _, _ = _label(hexv, 17, "#6B6B76", 1.0)
        parts.append(f'<g transform="translate({x},{y + 164})"><path fill="#6B6B76" d="{d2}"/></g>')
        d3, _, _ = _label(use, 16, "#9A9AA4", 0.2)
        parts.append(f'<g transform="translate({x},{y + 190})"><path fill="#9A9AA4" d="{d3}"/></g>')
    y += 244

    # ── Wordmark ───────────────────────────────────────────────────────
    heading("Wordmark only", 30)
    note("email signatures, surfaces where images may be blocked")
    wm, _, _, _ = wordmark_ink(88, INK, MUTED, 90, y)
    parts.append(wm)
    y += 150

    body = chr(10).join("  " + p for p in parts)
    write("04-guidelines/cheatsheet.svg", svg(W, round(y), body, "Zaino AI identity cheatsheet"))


cheatsheet()
print("wrote cheatsheet")
