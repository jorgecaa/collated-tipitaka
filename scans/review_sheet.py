"""Review sheets: headers of the pages around every non-standard segment change, labelled
with the name the plan gives them. Needs the _raw/ folders (before 'extract.py name').
Usage: python3 review_sheet.py output_prefix"""
import json, os, sys
from PIL import Image, ImageDraw
import extract, transitions, pagenum

def strip(path, label):
    im = Image.open(path).convert("L")
    if im.width > 1200:
        im = im.resize((760, round(im.height * 760 / im.width)))
    b = pagenum.header_band(im) or (0, 40)
    t = im.crop((0, max(0, b[0] - 4), im.width, b[1] + 4))
    t = t.resize((600, max(1, int(600 * t.height / im.width))))
    l = Image.new("L", (900, t.height + 2), 255); l.paste(t, (300, 1))
    ImageDraw.Draw(l).text((4, 2), label, fill=0)
    return l

prefix = sys.argv[1]; sheets = []; current = []; height = 0
for t in extract.MAN["volumes"]:
    c = t["folder"]
    rep = json.load(open(os.path.join(c, "_reading.json")))
    assign, _, _ = extract.plan(c)
    target = {os.path.basename(f): (d or "DISCARDED") for f, d, _ in assign}
    for k, seg in enumerate(rep["pdf_segments"]):
        for x in transitions.transitions(transitions.clean(seg["segments"])):
            if x["kind"] == "blank":
                continue
            for p in range(x["a"]["to"] - 1, x["b"]["from"] + 2):
                f = f"t{k}-{p:04d}.png"; path = os.path.join(c, "_raw", f)
                if os.path.exists(path):
                    s = strip(path, f"{c[:22]} t{k} pdf{p} -> {target.get(f)}")
                    current.append(s); height += s.height
            sep = Image.new("L", (900, 6), 0); current.append(sep); height += 6
            if height > 1800:
                sheets.append(current); current = []; height = 0
if current: sheets.append(current)
for i, h in enumerate(sheets):
    H = sum(x.height for x in h); r = Image.new("L", (900, H), 255); y = 0
    for x in h: r.paste(x, (0, y)); y += x.height
    r.save(f"{prefix}{i:02d}.png")
print(len(sheets), "sheets")
