"""Straighten the scanned pages that were scanned askew.

The skew of a page is the angle at which its lines of text are most sharply defined: the ink of
the page is projected onto the vertical axis along lines of that angle, and the angle whose
profile has the highest peaks (the sum of its squares) wins, searched from -3° to 3° every 0.1°
and then every 0.02° around the best. A page whose skew is at least THRESHOLD is rotated by it,
about its centre, keeping its size, its mode and its grey levels (white fills the corners); its
zone (zones.py) is measured again. Below THRESHOLD the lines drift less than 4 px across a page of
702 px: not worth resampling the image for.

Used by tools/commentary-scans/build.py for the commentaries' scans, and here for the root texts':
python3 scans/deskew.py [folder…] straightens the pages of scans/<folder>/ (none: all) in place and
writes what it did to scans/<folder>/_deskew.json ({"NNNN": angle}); a page listed there is not
measured again.
"""
import glob, json, os, sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
THRESHOLD = 0.3      # degrees
MIN_INK = 2000       # pixels of ink below which a page is not measured (nearly blank)
SAMPLE = 60000       # pixels of ink used for the measure


def _peaks(ys, xs, angle):
    y = np.round(ys - xs * np.tan(np.radians(angle))).astype(np.int64)
    h = np.bincount(y - y.min()).astype(np.float64)
    return float((h ** 2).sum())


def skew_angle(im):
    """The skew of a page in degrees (positive: its lines fall to the right), or None for a page
    with too little ink to tell."""
    ink = np.asarray(im.convert("L")) < 128
    ys, xs = np.nonzero(ink)
    if len(ys) < MIN_INK:
        return None
    if len(ys) > SAMPLE:
        keep = np.random.default_rng(0).choice(len(ys), SAMPLE, replace=False)
        ys, xs = ys[keep], xs[keep]
    xs = xs - xs.mean()
    coarse = np.arange(-3, 3.001, 0.1)
    best = coarse[int(np.argmax([_peaks(ys, xs, a) for a in coarse]))]
    fine = np.arange(best - 0.1, best + 0.1001, 0.02)
    return round(float(fine[int(np.argmax([_peaks(ys, xs, a) for a in fine]))]), 2)


def straighten(im, angle):
    """The page rotated by angle, with its size, its mode and its grey levels."""
    mode = im.mode
    grey = im.convert("L")
    levels = sorted(c for _, c in grey.getcolors(256) or [])
    turned = grey.rotate(angle, resample=Image.BICUBIC, fillcolor=255)
    if mode == "1":
        return turned.point(lambda v: 255 if v >= 128 else 0).convert("1")
    if levels and len(levels) <= 16:
        # back to the grey levels of the page (a scan of four greys stays of four greys)
        table = [min(levels, key=lambda c: abs(c - v)) for v in range(256)]
        turned = turned.point(table)
    if mode == "P":
        return turned.convert("P", palette=Image.ADAPTIVE, colors=max(2, min(256, len(levels) or 256)))
    return turned.convert(mode)


def save_like(im, path, original):
    """Writes im to path in place of original's file, as the file was saved (a palette of 2 bits
    stays of 2 bits), through a temporary file."""
    tmp = path + ".tmp.png"
    if im.mode == "P":
        colors = len(im.getcolors(256) or [])
        im.save(tmp, optimize=True, bits=2 if colors <= 4 else 8)
    else:
        im.save(tmp, optimize=True, dpi=original.info.get("dpi", (72, 72)))
    os.replace(tmp, path)


def deskew_file(path, threshold=THRESHOLD):
    """Measures the page and straightens it in place when its skew reaches the threshold.
    Returns its skew (None: not measured) and whether it was rotated."""
    with Image.open(path) as original:
        original.load()
    angle = skew_angle(original)
    if angle is None or abs(angle) < threshold:
        return angle, False
    save_like(straighten(original, angle), path, original)
    return angle, True


def _one(path):
    return path, deskew_file(path)


def main(wanted):
    sys.path.insert(0, HERE)
    from zones import zone
    for folder in sorted(glob.glob(os.path.join(HERE, "[0-9][0-9]-*"))):
        name = os.path.basename(folder)
        if wanted and name not in wanted:
            continue
        log_file = os.path.join(folder, "_deskew.json")
        log = json.load(open(log_file)) if os.path.exists(log_file) else {}
        pages = [p for p in sorted(glob.glob(os.path.join(folder, "[0-9][0-9][0-9][0-9].png")))
                 if os.path.basename(p)[:4] not in log]
        with ProcessPoolExecutor(os.cpu_count() or 2) as ex:
            done = [(p, a) for p, (a, turned) in ex.map(_one, pages, chunksize=16) if turned]
        if not done:
            print(f"{name}: none askew")
            continue
        zone_file = os.path.join(folder, "_zones.json")
        zones = json.load(open(zone_file)) if os.path.exists(zone_file) else {}
        for p, a in done:
            key = os.path.basename(p)[:4]
            log[key] = a
            z = zone(p)
            if z:
                zones[key] = z
            else:
                zones.pop(key, None)
        json.dump(dict(sorted(log.items())), open(log_file, "w"))
        json.dump(dict(sorted(zones.items())), open(zone_file, "w"))
        print(f"{name}: {len(done)} straightened {sorted(os.path.basename(p)[:4] for p, _ in done)[:12]}")


if __name__ == "__main__":
    main(set(sys.argv[1:]))
