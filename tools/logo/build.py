#!/usr/bin/env python3
"""The logo of the title bar, cut from the large logo (biglogo.png, black on white, 1254 px).

    python3 tools/logo/build.py

Writes public/images/logo.png: 96 px square (twice the 48 px it may be shown at), black with the
white made transparent, so that it sits on any background. The favicon (public/images/favicon.ico)
is the same wheel, made apart.

    python3 tools/logo/build.py --home

Writes only public/images/logo-home.png, the logo of the start page (shown when no text is open),
from the emblem the title bar shows since 2026-11-23 (tools/logo/emblem.png, black on white, 1254 px;
biglogo.png is the former wheel): cropped to its ink, 480 px high (twice the 240 px it is shown at), made the same way.
"""
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SIZE = 96

big = Image.open(ROOT / 'biglogo.png').convert('L')

if '--home' in sys.argv:
    ink = ImageOps.invert(Image.open(ROOT / 'tools/logo/emblem.png').convert('L'))
    ink = ink.crop(ink.point(lambda v: 255 if v > 24 else 0).getbbox())
    height = 480
    ink = ink.resize((round(ink.width * height / ink.height), height), Image.LANCZOS)
    home = Image.new('LA', ink.size, 0)
    home.putalpha(ink)
    out = ROOT / 'public/images/logo-home.png'
    home.save(out, optimize=True)
    print(f"{out.relative_to(ROOT)}: {home.size[0]}x{home.size[1]}, {out.stat().st_size} bytes")
    sys.exit()
small = big.resize((SIZE, SIZE), Image.LANCZOS)
logo = Image.new('LA', small.size, 0)
logo.putalpha(ImageOps.invert(small))  # black ink opaque, white paper transparent
logo.save(ROOT / 'public/images/logo.png', optimize=True)
print(f"public/images/logo.png: {(ROOT / 'public/images/logo.png').stat().st_size} bytes")
