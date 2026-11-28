"""Locate the page header of a scan, and read its page number with Tesseract.

header_band() finds the first line of ink on the page (the header); glyphs.py uses it.
read() is the first approach that was tried: it crops the left and right corners of the
header and runs Tesseract (model 'mya') restricted to Burmese digits. It was too
unreliable (~35 % correct) and was replaced by glyphs.py; it is kept for reference.
"""
import subprocess
import numpy as np
from PIL import Image

DIGITS = "၀၁၂၃၄၅၆၇၈၉"
TO_ARABIC = {c: str(i) for i, c in enumerate(DIGITS)}


def header_band(im):
    """Return (y0, y1) of the first line of ink in the top 25 % of the page."""
    a = np.asarray(im.convert("L"), dtype=np.uint8)
    h, w = a.shape
    ink = (a[: h // 4, int(w * .05): int(w * .95)] < 128).sum(axis=1)
    threshold = max(2, w * .004)       # ignores isolated dust specks
    min_height = max(5, h * .006)      # a line of text, not a speck
    # runs of rows with ink (gaps of up to 3 rows are tolerated)
    runs, start, end, gap = [], None, None, 0
    for y in range(len(ink)):
        if ink[y] > threshold:
            start = y if start is None else start
            end, gap = y, 0
        elif start is not None:
            gap += 1
            if gap > 3:
                runs.append((start, end))
                start, gap = None, 0
    if start is not None:
        runs.append((start, end))
    for y0, y1 in runs:
        if y1 - y0 + 1 >= min_height:
            return max(0, y0 - 4), min(h, y1 + 5)
    return None


def ocr_digits(im):
    im = im.convert("L").resize((im.width * 3, im.height * 3), Image.LANCZOS)
    r = subprocess.run(
        ["tesseract", "-", "-", "-l", "mya", "--psm", "7",
         "-c", f"tessedit_char_whitelist={DIGITS}"],
        input=_png(im), capture_output=True)
    txt = r.stdout.decode("utf-8", "ignore")
    return "".join(TO_ARABIC[c] for c in txt if c in TO_ARABIC)


def _png(im):
    import io
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


def read(path):
    """Return (number|None, left_reading, right_reading)."""
    im = Image.open(path)
    band = header_band(im)
    if band is None:
        return None, "", ""
    y0, y1 = band
    w = im.width
    left = ocr_digits(im.crop((0, y0, int(w * .22), y1)))
    right = ocr_digits(im.crop((int(w * .78), y0, w, y1)))
    readings = [x for x in (left, right) if x]
    num = int(readings[0]) if len(readings) == 1 else None
    return num, left, right


if __name__ == "__main__":
    import sys
    for p in sys.argv[1:]:
        print(p, *read(p))
