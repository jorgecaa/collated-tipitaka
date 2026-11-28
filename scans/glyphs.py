"""Read the page number from the "signature" (shape) of each Burmese digit.

Each digit in the header is one connected stroke. Its crop is normalised to a fixed grid
and compared with templates of the ten digits learnt from pages whose number is known
(train_templates.py). The number is the run of strokes at the outer edge of the header
(left on even pages, right on odd pages).
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

import pagenum

N = 16                      # side of the signature grid
HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATES = os.path.join(HERE, "digit_templates.json")


def strokes(binary):
    """Connected components (8-neighbourhood) sorted left to right.
    Specks that are small relative to the band height are dropped."""
    lab, n = ndimage.label(binary, structure=np.ones((3, 3)))
    minimum = max(6, (binary.shape[0] * .12) ** 2)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        m = lab[sl] == i
        if m.sum() < minimum:
            continue
        out.append({"x0": sl[1].start, "x1": sl[1].stop, "y0": sl[0].start, "y1": sl[0].stop, "m": m})
    return sorted(out, key=lambda t: t["x0"])


def signature(t):
    m = t["m"].astype(np.float32)
    h, w = m.shape
    side = max(h, w)
    canvas = np.zeros((side, side), np.float32)
    canvas[(side - h) // 2:(side - h) // 2 + h, (side - w) // 2:(side - w) // 2 + w] = m
    f = np.asarray(Image.fromarray((canvas * 255).astype(np.uint8)).resize((N, N), Image.BILINEAR),
                   np.float32) / 255
    return np.concatenate([f.ravel(), [w / h]])


def outer_group(ts, side, width):
    """Contiguous strokes at the outer edge of the header: the candidate number.
    The zones are measured on the printed extent of the header, not on the image width,
    because scan margins vary between printings."""
    if not ts:
        return []
    xa, xb = min(t["x0"] for t in ts), max(t["x1"] for t in ts)
    zone = (xb - xa) * .22
    if side == "left":
        ts = [t for t in ts if t["x0"] < xa + zone]
        order = ts
    else:
        ts = [t for t in ts if t["x1"] > xb - zone]
        order = ts[::-1]
    group = []
    for t in order:
        if group:
            prev = group[-1]
            gap = (t["x0"] - prev["x1"]) if side == "left" else (prev["x0"] - t["x1"])
            if gap > 1.2 * max(g["y1"] - g["y0"] for g in group):
                break
        group.append(t)
    return group if side == "left" else group[::-1]


def _text_box(im, y_from):
    """Horizontal extent (x0, x1) of the body text below the header."""
    a = np.asarray(im.convert("L"))[y_from:int(im.height * .9)] < 128
    cols = np.where(a.sum(axis=0) > a.shape[0] * .01)[0]
    if len(cols) < 10:
        return None
    return int(np.percentile(cols, 1)), int(np.percentile(cols, 99))


def candidates(path, aligned=False):
    """Return {'left': [strokes], 'right': [strokes]} of the header. With aligned=True a
    group only counts if it is aligned with the edge of the text box (the number is; a
    centred title is not); used to decide the side of the number on doubtful pages."""
    im = Image.open(path)
    if im.width > 1200:   # 2004 reprint: scanned at ~3× resolution; brought to the series size
        im = im.convert("L").resize((760, round(im.height * 760 / im.width)), Image.LANCZOS)
    band = pagenum.header_band(im)
    if band is None:
        return {"left": [], "right": []}, im.width
    b = np.asarray(im.convert("L"))[band[0]:band[1]] < 128
    ts = strokes(b)
    out = {"left": outer_group(ts, "left", im.width), "right": outer_group(ts, "right", im.width)}
    box = _text_box(im, band[1] + 5) if aligned else None
    if box:
        x0, x1 = box
        tol = (x1 - x0) * .06
        if out["left"] and abs(out["left"][0]["x0"] - x0) > tol:
            out["left"] = []
        if out["right"] and abs(out["right"][-1]["x1"] - x1) > tol:
            out["right"] = []
    return out, im.width


def holes(m):
    """Number of enclosed holes in the stroke (၀, ၆, ၉ have one; ၁, ၈… none)."""
    lab, n = ndimage.label(np.pad(~m, 1, constant_values=True))
    return n - 1


def learn(samples):
    """samples: {digit: [stroke, …]} → templates {digit: {'signature': mean, 'holes': [allowed]}}."""
    out = {}
    for d, ts in samples.items():
        hs = [holes(t["m"]) for t in ts]
        allowed = sorted({h for h in hs if hs.count(h) >= max(1, len(hs) // 50)})
        out[d] = {"signature": np.mean([signature(t) for t in ts], axis=0).tolist(), "holes": allowed}
    return out


def number_side(path, reader, threshold=6.0):
    """'left' / 'right' if only on that side of the header there is a group of 1–3 strokes
    shaped like digits (even if the reading is not certain); None if it cannot be told."""
    cands, _ = candidates(path, aligned=True)
    sides = [side for side, g in cands.items()
             if 1 <= len(g) <= 3 and all(reader.classify(t)[1] < threshold for t in g)]
    return sides[0] if len(sides) == 1 else None


class Reader:
    def __init__(self, templates=None):
        p = templates or json.load(open(TEMPLATES))
        self.digits = sorted(p)
        self.C = np.array([p[d]["signature"] for d in self.digits], np.float32)
        self.H = [set(p[d]["holes"]) for d in self.digits]

    def classify(self, t):
        f = signature(t)
        h = holes(t["m"])
        d = np.linalg.norm(self.C - f, axis=1)
        d = np.where([h in hs for hs in self.H], d, np.inf)
        i = int(np.argmin(d))
        order = np.sort(d)
        margin = float(order[1] - order[0]) if np.isfinite(order[1]) else 99.0
        return self.digits[i], float(order[0]), margin

    def read(self, path, threshold=2.2):
        """(number|None, detail). A side counts if all its strokes look like a digit."""
        cands, _ = candidates(path)
        readings = {}
        for side, g in cands.items():
            if not g or len(g) > 3:
                continue
            res = [self.classify(t) for t in g]
            if all(dist < threshold for _, dist, _ in res):
                readings[side] = ("".join(d for d, _, _ in res), max(dist for _, dist, _ in res))
        if len(readings) == 1:
            side, (txt, dist) = next(iter(readings.items()))
            return int(txt), {"side": side, "dist": round(dist, 2)}
        return None, {k: v for k, v in readings.items()}
