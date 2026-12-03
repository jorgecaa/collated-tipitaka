"""Compute the printed area of every scanned page (to show it without the blank margins).

For each scans/<folder>/NNNN.png the box holding the printed text (header, body and notes)
is found. The images are NOT modified; the "cleaning" is only for measuring:
  1. specks are dropped: very small connected strokes (dust, scanning dots);
  2. marks touching the edge of the image are dropped (scanner shadows and black bands);
  3. the box covers all the remaining ink (header, body, titles, notes and closing lines,
     even when separated by large spaces), plus a 1.5 % safety margin on each side.
Small Burmese signs inside the block do not matter: the surrounding lines of text define
the box, and the safety margin covers those at the edge.

Almost blank pages (empty versos, a single printer's line) get no zone: they are shown whole.

Output: scans/<folder>/_zones.json = {"NNNN": [x0, y0, x1, y1, width, height]}, with the box
in fractions of the sheet (0–1) and the image size in pixels.

Usage: python3 zones.py [folder…]
"""
import glob, json, os, pathlib, re, sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SPECK = 2.5e-5     # maximum area of a speck, as a fraction of the sheet
EDGE = 0.005       # a mark closer than this to the image edge belongs to the scan
MARGIN = 0.015     # safety margin on each side
MINIMUM = 0.05     # if the ink covers less than this of the sheet, the page is not cropped


def zone(path):
    im = Image.open(path).convert("L")
    w, h = im.size
    ink = np.asarray(im) < 128
    lab, n = ndimage.label(ink, structure=np.ones((3, 3)))
    if n == 0:
        return None
    boxes = ndimage.find_objects(lab)
    areas = ndimage.sum(ink, lab, index=np.arange(1, n + 1))
    bx, by = EDGE * w, EDGE * h
    x0 = y0 = None
    for (sy, sx), area in zip(boxes, areas):
        if area <= SPECK * w * h:
            continue                     # speck
        if sx.start <= bx or sy.start <= by or sx.stop >= w - bx or sy.stop >= h - by:
            continue                     # mark stuck to the edge of the scan
        if x0 is None:
            x0, y0, x1, y1 = sx.start, sy.start, sx.stop, sy.stop
        else:
            x0, y0 = min(x0, sx.start), min(y0, sy.start)
            x1, y1 = max(x1, sx.stop), max(y1, sy.stop)
    if x0 is None or (x1 - x0) * (y1 - y0) < MINIMUM * w * h:
        return None                      # almost blank page: shown whole
    return [round(max(0.0, x0 / w - MARGIN), 4), round(max(0.0, y0 / h - MARGIN), 4),
            round(min(1.0, x1 / w + MARGIN), 4), round(min(1.0, y1 / h + MARGIN), 4), w, h]


def _one(path):
    try:
        return path, zone(path)
    except Exception as e:
        return path, f"error: {e}"


def folders():
    man = json.load(open(os.path.join(HERE, "manifest.json")))
    return [t["folder"] for t in man["volumes"]]


if __name__ == "__main__":
    for c in sys.argv[1:] or folders():
        if os.path.basename(c) != c or c in (".", ".."):   # a folder of scans/, not a path out of it
            raise SystemExit(f"{c}: not a folder of scans/")
        files = sorted(glob.glob(os.path.join(HERE, c, "[0-9][0-9][0-9][0-9].png")))
        with ProcessPoolExecutor(4) as ex:
            res = list(ex.map(_one, files, chunksize=8))
        zones = {re.search(r"(\d{4})\.png$", p).group(1): z for p, z in res if isinstance(z, list)}
        uncropped = [(os.path.basename(p), z) for p, z in res if not isinstance(z, list)]
        pathlib.Path(HERE, c, "_zones.json").write_text(json.dumps(zones), encoding="utf-8")
        widths = [z[2] - z[0] for z in zones.values()]
        heights = [z[3] - z[1] for z in zones.values()]
        print(f"{c}: {len(zones)} zones | printed width median {np.median(widths):.2f} (min {min(widths):.2f}, max {max(widths):.2f})"
              f" | height median {np.median(heights):.2f} (min {min(heights):.2f}, max {max(heights):.2f})"
              f" | uncropped: {len(uncropped)}{' ' + str([e[0] for e in uncropped][:6]) if uncropped else ''}")
