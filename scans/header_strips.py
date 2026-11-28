"""Compose the header bands of several pages into one image (for checking by eye).
Usage: python3 header_strips.py output.png img1.png img2.png …"""
import sys
from PIL import Image, ImageDraw
import pagenum
out, paths = sys.argv[1], sys.argv[2:]
strips = []
for p in paths:
    im = Image.open(p).convert("L")
    b = pagenum.header_band(im) or (0, 40)
    t = im.crop((0, max(0, b[0] - 6), im.width, b[1] + 6)).resize((700, int(700 * (b[1] - b[0] + 12) / im.width)))
    canvas = Image.new("L", (900, t.height + 4), 255); canvas.paste(t, (200, 2))
    ImageDraw.Draw(canvas).text((4, 4), p.rsplit("/", 1)[-1], fill=0)
    strips.append(canvas)
H = sum(t.height for t in strips); res = Image.new("L", (900, H), 255); y = 0
for t in strips: res.paste(t, (0, y)); y += t.height
res.save(out)
