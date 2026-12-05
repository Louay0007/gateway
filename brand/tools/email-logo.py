#!/usr/bin/env python3
"""Rebuild the transparent white lockup used in the email shell.

The brand pack ships the horizontal lockup as WHITE INK ON A BLACK SQUARE
(`zaino-lockup-horizontal-white-1920.png`, 1920×1920 RGB). Email needs the
opposite: white ink on TRANSPARENT, so the same file reads correctly on the
black header the shell draws and on any light surface a template picks, and
so a client that blocks images still shows a text `alt` instead of a black
box with a white mark floating in it.

This turns luminance into alpha (white ink survives, the black ground is
dropped, the muted grey "AI" keeps its grey because alpha carries it), crops
to the ink bounding box, and exports at 2× the 150px display width the layout
uses.

    python3 brand/tools/email-logo.py

Writes portal/public/logo/zaino-lockup-white.png and zaino-mark-white.png.
Idempotent: rerunning reproduces the same files from the same source.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC_LOCKUP = ROOT / "brand/01-logo/png/zaino-lockup-horizontal-white-1920.png"
SRC_MARK = ROOT / "portal/public/logo/zaino-curved-z-white.png"
OUT_DIR = ROOT / "portal/public/logo"


def luminance_to_alpha(img: Image.Image, floor: int = 8) -> Image.Image:
    """White ink on transparent: alpha = luminance, colour = white."""
    lum = img.convert("L").point(lambda v: 0 if v < floor else v)
    out = Image.new("RGBA", img.size, (255, 255, 255, 0))
    out.putalpha(lum)
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    lockup = luminance_to_alpha(Image.open(SRC_LOCKUP))
    bbox = lockup.getchannel("A").getbbox()
    if bbox is None:
        raise SystemExit(f"{SRC_LOCKUP} has no visible ink — nothing to export")
    lockup = lockup.crop(bbox)
    width = 360  # 2× the 150px display width in lib/email/layout.ts
    height = round(lockup.height * width / lockup.width)
    lockup = lockup.resize((width, height), Image.LANCZOS)
    lockup.save(OUT_DIR / "zaino-lockup-white.png", optimize=True)
    print(f"wrote {OUT_DIR / 'zaino-lockup-white.png'} {lockup.size}")

    mark = Image.open(SRC_MARK).convert("RGBA")
    mb = mark.getchannel("A").getbbox()
    if mb is not None:
        mark = mark.crop(mb)
    mw = 128
    mh = round(mark.height * mw / mark.width)
    mark = mark.resize((mw, mh), Image.LANCZOS)
    mark.save(OUT_DIR / "zaino-mark-white.png", optimize=True)
    print(f"wrote {OUT_DIR / 'zaino-mark-white.png'} {mark.size}")


if __name__ == "__main__":
    main()
