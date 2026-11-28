#!/usr/bin/env python3
"""The logo of the title bar, cut from the large logo (biglogo.png, black on white, 1254 px).

    python3 tools/logo/build.py

Writes public/images/logo.png: 96 px square (twice the 48 px it may be shown at), black with the
white made transparent, so that it sits on any background. The favicon (public/images/favicon.ico)
is the same wheel, made apart.
"""
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SIZE = 96

big = Image.open(ROOT / 'biglogo.png').convert('L')
small = big.resize((SIZE, SIZE), Image.LANCZOS)
logo = Image.new('LA', small.size, 0)
logo.putalpha(ImageOps.invert(small))  # black ink opaque, white paper transparent
logo.save(ROOT / 'public/images/logo.png', optimize=True)
print(f"public/images/logo.png: {(ROOT / 'public/images/logo.png').stat().st_size} bytes")
