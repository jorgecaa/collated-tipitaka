"""Render the pages of the PTS editions of the commentaries, for the P page marks of the aṭṭhakathā.

Usage:
  python3 tools/edition-scans/commentaries.py PTS_COMMENTARIES [OUT]

PTS_COMMENTARIES is the folder of the PDFs, only read. Each text page is written to
OUT/pts/<book>/<volume>/<printed page>.jpg (OUT is server-data/edition-scans by default, not
committed: copy it to each install), where the reader asks for it (scripts/pts-commentaries.js names
the volume of each text). A page already there is kept; delete it to render it again.

VOLUMES gives for each volume its PDF and its stretches of pages: (first printed page, last, what is
added to a printed page to have its PDF page). They were read on the printed numbers of every page
(OCR of the headers, 2026-12-18). The indexes after the text are left out: no mark leads to them.
The Dhammapada's commentary stops at page 159 of its first volume. Two PDFs are not used: the fourth
volume of the Aṅguttara's, the only one there is of it, without pages 14-15, and the fifth of the
Majjhima's alone (1938), taken from the 1977 reprint of IV and V as the rest (Jorge, 2026-12-18).
"""
import argparse, io, os, unicodedata
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context

from build import DEFAULT_OUT

WIDTH = 700     # px of a page, cut to its print
MARGIN = 0.035  # of the width of the print, left around it

# volume → (beginning of the PDF's path, unique in the folder, stretches)
VOLUMES = {
    "DN-a:I": ("Digha Nikaya/Sumangala-Vilasini-pt-1", [(1, 320, 17)]),
    "DN-a:II": ("Digha Nikaya/The-Sumangala-vilasini-p2", [(349, 696, -333)]),
    "DN-a:III": ("Digha Nikaya/Sumangala-vilasini-p3", [(697, 1064, -689)]),
    "MN-a:I": ("Majjhima Nikaya/Papancasudani-VOL I.", [(1, 302, 11)]),
    "MN-a:II": ("Majjhima Nikaya/Papancasudani-VOL II.", [(1, 423, 11)]),
    "MN-a:III": ("Majjhima Nikaya/Papancasudani-VOL III.", [(1, 454, 9)]),
    "MN-a:IV": ("Majjhima Nikaya/Papancasudani-VOL IV-V.", [(1, 239, 11)]),
    "MN-a:V": ("Majjhima Nikaya/Papancasudani-VOL IV-V.", [(1, 110, 257)]),
    "SN-a:I": ("Samyutta Nikaya/Sarttha Ppakini Volume 1", [(1, 356, 14)]),
    "SN-a:II": ("Samyutta Nikaya/Sarttha Ppakini Volume 2", [(1, 404, 14)]),
    "SN-a:III": ("Samyutta Nikaya/Sarttha Ppakini Volume 3", [(1, 309, 14)]),
    "Khp-a:0": ("Khuddaka Nikaya/Paramatthajotikā 1", [(11, 253, -5)]),
    "Dhp-a:I": ("Khuddaka Nikaya/The Commentary on the Dhammapada, Vol. 1", [(1, 159, 2)]),
    "Thig-a:0": ("Khuddaka Nikaya/Paramatthadīpanī, Dhammapāla's Commentary on the Therīgāthā", [(1, 301, 28)]),
    "Pv-a:0": ("PTS-Peta-Vatthu-Commentary-Hardy-1894", [(1, 287, 11)]),
    "Dhs-a:0": ("Abhidhamma/The Atthasālinī", [(1, 430, 9)]),
    "Pp-a:0": ("Abhidhamma/3. Puggala-Paññatti-Atthakathā", [(170, 254, -169)]),
    "Kv-a:0": ("Abhidhamma/Kathāvatthuppakaraṇa-Aṭṭhakathā", [(1, 202, 10)]),
    "Yam-a:0": ("Abhidhamma/2. Yamakappakaraṇatthakathā", [(51, 107, -50)]),
}


# the names of the files are not all composed the same way (ñ, or n and a tilde)
def composed(name):
    return unicodedata.normalize("NFC", name)


def pdfs(folder):
    files = [os.path.relpath(os.path.join(root, name), folder)
             for root, _, names in os.walk(folder) for name in names if name.endswith(".pdf")]
    found = {}
    for volume, (start, _) in VOLUMES.items():
        matches = [file for file in files if composed(file).startswith(composed(start))]
        if len(matches) != 1:
            raise SystemExit(f"{volume}: {len(matches)} PDFs begin with {start}")
        found[volume] = os.path.join(folder, matches[0])
    return found


# the page cut to its print: the sheets have margins of all sizes
def page_image(page):
    import fitz
    from PIL import Image, ImageOps

    zoom = 2000 / page.rect.width
    pixels = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), colorspace=fitz.csGRAY, alpha=False)
    image = Image.open(io.BytesIO(pixels.tobytes("png"))).convert("L")
    step = 8    # a speck of the scan is lost in the mean of its square, a letter is not
    box = image.reduce(step).point(lambda value: 255 if value < 190 else 0).getbbox()
    if box:
        image = image.crop([min(v * step, limit) for v, limit in zip(box, image.size * 2)])
    image = ImageOps.expand(image, round(image.width * MARGIN), 255)
    return image.resize((WIDTH, round(image.height * WIDTH / image.width)), Image.LANCZOS)


def render(job):
    import fitz

    pdf, directory, stretches = job
    os.makedirs(directory, exist_ok=True)
    written = 0
    with fitz.open(pdf) as document:
        for first, last, offset in stretches:
            for number in range(first, last + 1):
                destination = os.path.join(directory, f"{number}.jpg")
                if os.path.exists(destination):
                    continue
                page_image(document[number + offset - 1]).save(destination + ".part", "JPEG", quality=78)
                os.replace(destination + ".part", destination)
                written += 1
    return written


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("scans")
    parser.add_argument("out", nargs="?", default=DEFAULT_OUT)
    args = parser.parse_args()
    files = pdfs(args.scans)
    jobs = [(files[volume], os.path.join(args.out, "pts", *volume.split(":")), stretches)
            for volume, (_, stretches) in VOLUMES.items()]
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1), mp_context=get_context("spawn")) as pool:
        for volume, written in zip(VOLUMES, pool.map(render, jobs)):
            print(f"{volume}: {written} pages rendered", flush=True)
