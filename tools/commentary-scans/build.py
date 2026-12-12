"""Scans of the Sixth Council commentaries (aṭṭhakathā) and subcommentaries (ṭīkā, TIKA_VOLUMES),
for the scan panel of their texts.

The source is a folder of PDFs ("atthakatha-side-by-side") in which every sheet holds, on the left,
a Roman transcription of a page and, on the right, the scanned Burmese page, embedded as one
image. The scan is that image, taken as it is (no re-rendering); the page number is read from the
transcription's header ("Mūlapaṇṇāsaṭṭhakathā   87"), which is text, not from the image.

For each PDF of VOLUMES:
  1. the printed number of every sheet: the number of its header, kept when a nearby sheet has the
     same offset (sheet − number), so that a stray number (a year on the title page) is dropped; a
     sheet without a header between two kept ones at the same offset takes the number between them;
  2. the largest image of each numbered sheet, scaled to the width of the root scans (702 px), as
     server-data/commentary-scans/<folder>/NNNN.png, with _pages.json (sheet of each page, the
     numbers missing) and _zones.json (the printed area, as scans/zones.py computes it); a page
     scanned askew is straightened (scans/deskew.py), and a blank image beside a page of text is
     left out (the page is missing);
  3. server-data/commentary-scans/vri_index.json: for every commentary text, the folder of each
     volume of its M marks, its marks and their errata, in the format of scans/vri_index.json,
     which the server (server/scans) reads beside that one.
A PDF that holds two books (Cūḷaniddesa and Netti) is split where its numbers start again.

Which PDF holds which text was found by comparing the words after each M mark of the texts with
the transcription of the page of that number (verify.mjs does it for every mark).

Not committed (server-data/); copy server-data/commentary-scans/ to each install.

Usage: python3 tools/commentary-scans/build.py PATH/TO/atthakatha-side-by-side [folder…]
       python3 tools/commentary-scans/build.py PATH/TO/tika-side-by-side [folder…]
       (the folders to build, of the PDFs in that folder; none: all of them. The index, of the
       commentaries and the subcommentaries, is written each time from what is built.)
       python3 tools/commentary-scans/build.py PATH/TO/atthakatha-side-by-side --train
       (learns digit_templates.json from the scans in the cache; then build again)
"""
import collections, hashlib, json, os, pathlib, random, re, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / "server-data" / "commentary-scans"
# each sheet's scan, by its number in the PDF, with its zone and its header's reading: the folders'
# pages are hard links to these (no space twice), so that a new numbering takes no new extraction
CACHE = ROOT / "node_modules" / ".cache" / "commentary-scans"
sys.path.insert(0, str(ROOT / "scans"))
from zones import zone            # noqa: E402  the printed area, as for the root scans
from vri_index import errata      # noqa: E402  the VRI marks that break their sequence
import glyphs                     # noqa: E402  the Burmese digits of a header
import deskew                     # noqa: E402  the pages scanned askew, straightened

WIDTH = 702   # the width of the root scans (scans/*/NNNN.png)

# PDF → its folders, each with the VRI file prefixes it holds and the volume of their M marks
VOLUMES = [
    ("01_VinA_Parajikakanda_1.pdf", [("a01-vin-parajikakanda-1", {"3a": "1"})]),
    ("02_VinA_Parajikakanda_2.pdf", [("a02-vin-parajikakanda-2", {"3a": "2"})]),
    ("03_VinA_Pacityadi.pdf", [("a03-vin-pacityadi", {"3b": ""})]),
    ("04_VinA_Mahavagga.pdf", [("a04-vin-mahavagga", {"3c": ""})]),
    ("04_VinA_Culavaggadi.pdf", [("a05-vin-culavaggadi", {"3d": "", "3e": ""})]),
    ("05_VinA_Kankhavitarani.pdf", [("a06-vin-kankhavitarani", {"5f": ""})]),
    ("06_VinA_Vinayasangaha.pdf", [("a07-vin-vinayasangaha", {"5g": ""})]),
    ("07_DiA_Silakkhandhavagga.pdf", [("a08-dn1-silakkhandhavagga", {"fa": "1"})]),
    ("08_DiA_Mahavagga.pdf", [("a09-dn2-mahavagga", {"fb": "2"})]),
    ("09_DiA_Pathikavagga.pdf", [("a10-dn3-pathikavagga", {"fc": "3"})]),
    ("10_MaA_Mulapannasa_1.pdf", [("a11-mn1-mulapannasa-1", {"ga": "1"})]),
    ("11_MaA_Mulapannasa_2.pdf", [("a12-mn1-mulapannasa-2", {"ga": "2"})]),
    ("12_MaA_Majjhimapannasa.pdf", [("a13-mn2-majjhimapannasa", {"gb": "3"})]),
    ("13_MaA_Uparipannasa.pdf", [("a14-mn3-uparipannasa", {"gc": "4"})]),
    ("16_SamA_Samyutta_3.pdf", [("a15-sn1-sagathavagga", {"ha": "1"})]),
    ("15_SamA_Samyutta_2.pdf", [("a16-sn2-nidana-khandha", {"hb": "2", "hc": "2"})]),
    ("14_SamA_Samyutta_1.pdf", [("a17-sn3-salayatana-mahavagga", {"hd": "3", "he": "3"})]),
    ("17_AnA_Anguttara_1.pdf", [("a18-an1-ekanipata", {"ia": "1"})]),
    ("18_AnA_Anguttara_2.pdf", [("a19-an2-duka-catukka", {"ib": "2", "ic": "2", "id": "2"})]),
    ("19_AnA_Anguttara_3.pdf", [("a20-an3-pancaka-ekadasaka", {p: "3" for p in ("ie", "if", "ig", "ih", "ii", "ij", "ik")})]),
    ("20_KhuA_Khuddakapatha.pdf", [("a21-kn-khuddakapatha", {"ja": ""})]),
    ("21_KhuA_Dhammapada_1.pdf", [("a22-kn-dhammapada-1", {"jb": "1"})]),
    ("22_KhuA_Dhammapada_2.pdf", [("a23-kn-dhammapada-2", {"jb": "2"})]),
    ("23_KhuA_Udana.pdf", [("a24-kn-udana", {"jc": ""})]),
    ("24_KhuA_Itivuttaka.pdf", [("a25-kn-itivuttaka", {"jd": ""})]),
    ("25_KhuA_Suttanipata_1.pdf", [("a26-kn-suttanipata-1", {"je": "1"})]),
    ("26_KhuA_Suttanipata_2.pdf", [("a27-kn-suttanipata-2", {"je": "2"})]),
    ("27_KhuA_Vimanavatthu.pdf", [("a28-kn-vimanavatthu", {"jf": ""})]),
    ("28_KhuA_Petavatthu.pdf", [("a29-kn-petavatthu", {"jg": ""})]),
    ("29_KhuA_Theragatha_1.pdf", [("a30-kn-theragatha-1", {"jh": "1"})]),
    ("30_KhuA_Theragatha_2.pdf", [("a31-kn-theragatha-2", {"jh": "2"})]),
    ("31_KhuA_Therigatha.pdf", [("a32-kn-therigatha", {"ji": ""})]),
    ("32_KhuA_Apadana_1.pdf", [("a33-kn-apadana-1", {"jj": "1"})]),
    ("33_KhuA_Apadana_2.pdf", [("a34-kn-apadana-2", {"jj": "2"})]),
    ("34_KhuA_Buddhavamsa.pdf", [("a35-kn-buddhavamsa", {"jk": ""})]),
    ("35_KhuA_Cariyapitaka.pdf", [("a36-kn-cariyapitaka", {"jl": ""})]),
    *[(f"{35 + n}_KhuA_Jataka_{n}.pdf", [(f"a{36 + n}-kn-jataka-{n}", {"jm": str(n)})]) for n in range(1, 8)],
    ("43_KhuA_Mahaniddesa.pdf", [("a44-kn-mahaniddesa", {"jn": ""})]),
    ("44-45_KhuA_Culaniddesa_Netti.pdf", [("a45-kn-culaniddesa", {"jo": ""}), ("a46-kn-netti", {"jq": ""})]),
    ("46_KhuA_Patisambhidamagga_1.pdf", [("a47-kn-patisambhidamagga-1", {"jp": "1"})]),
    ("47_KhuA_Patisambhidamagga_2.pdf", [("a48-kn-patisambhidamagga-2", {"jp": "2"})]),
    ("48_AbhiA_Atthasalini.pdf", [("a49-abh-atthasalini", {"4a": ""})]),
    ("49_AbhiA_Sammohavinodani.pdf", [("a50-abh-sammohavinodani", {"4b": ""})]),
    ("50_AbhiA_Pancapakarana.pdf", [("a51-abh-pancapakarana", {p: "" for p in ("4c", "4d", "4e", "4f", "4g")})]),
    ("51_Vism_Visuddhimagga_1.pdf", [("a52-visuddhimagga-1", {"pa": "1"})]),
    ("52_Vism_Visuddhimagga_2.pdf", [("a53-visuddhimagga-2", {"pb": "2"})]),
]

# the subcommentaries (ṭīkā), from the PDFs of "tika-side-by-side", in the same way. "6a*a" is the
# files of 6a whose name ends in "a" after its number (6a0a: the anuṭīkā beside the mūlaṭīkā 6a0).
# A PDF of two books numbered apart gives two folders.
_PANCA = ("6c", "6d", "6e", "6f", "6g")
TIKA_VOLUMES = [
    ("01_ViT_Saratthadipani_1.pdf", [("t01-vin-saratthadipani-1", {"5a": "1"})]),
    ("02_ViT_Saratthadipani_2.pdf", [("t02-vin-saratthadipani-2", {"5a": "2"})]),
    ("03_ViT_Saratthadipani_3.pdf", [("t03-vin-saratthadipani-3", {p: "3" for p in ("5b", "5c", "5d", "5e")})]),
    ("04_ViT_Vimativinodani_1.pdf", [("t04-vin-vimativinodani-1", {"5i": "1"})]),
    ("05_ViT_Vimativinodani_2.pdf", [("t05-vin-vimativinodani-2", {"5i": "2"})]),
    ("06_ViT_Vajirabuddhi.pdf", [("t06-vin-vajirabuddhi", {"5h": ""})]),
    ("07_ViT_Kankhavitarani.pdf", [("t07-vin-kankhavitarani-tika", {"5k": ""})]),
    ("08_DiT_Silakkhandhavagga.pdf", [("t08-dn1-silakkhandhavagga", {"ka": "1"})]),
    ("09_DiT_Sadhuvilasini_1.pdf", [("t09-dn1-sadhuvilasini-1", {"ka*a": "1"})]),
    ("10_DiT_Sadhuvilasini_2.pdf", [("t10-dn1-sadhuvilasini-2", {"ka*a": "2"})]),
    ("11_DiT_Mahavagga.pdf", [("t11-dn2-mahavagga", {"kb": "2"})]),
    ("12_DiT_Pathikavagga.pdf", [("t12-dn3-pathikavagga", {"kc": "3"})]),
    ("13_MaT_Mulapannasa_1.pdf", [("t13-mn1-mulapannasa-1", {"la": "1"})]),
    ("14_MaT_Mulapannasa_2.pdf", [("t14-mn1-mulapannasa-2", {"la": "2"})]),
    ("15_MaT_Majjhima_Uparipannasa.pdf", [("t15-mn2-mn3-majjhima-uparipannasa", {"lb": "2", "lc": "2"})]),
    ("16_SaT_Samyutta_1.pdf", [("t16-sn1-sagathavagga", {"ma": "1"})]),
    ("17_SaT_Samyutta_2.pdf", [("t17-sn2-sn5-nidana-mahavagga", {p: "2" for p in ("mb", "mc", "md", "me")})]),
    ("18_AnT_Anguttara_1.pdf", [("t18-an1-ekakanipata", {"na": "1"})]),
    ("19_AnT_Anguttara_2.pdf", [("t19-an2-duka-catukka", {p: "2" for p in ("nb", "nc", "nd")})]),
    ("20_AnT_Anguttara_3.pdf", [("t20-an3-pancaka-ekadasaka", {p: "3" for p in ("ne", "nf", "ng", "nh", "ni", "nj", "nk")})]),
    ("21_KhuT_Netti.pdf", [("t21-kn-netti-tika", {"oq": ""}), ("t22-kn-nettivibhavini", {"oq*a": ""})]),
    ("22_AbhiT_Dhammasangani.pdf", [("t23-abh-dhammasangani-mula", {"6a": ""}),
                                    ("t24-abh-dhammasangani-anu", {"6a*a": ""})]),
    ("23_AbhiT_Vibhanga.pdf", [("t25-abh-vibhanga-mula", {"6b": ""}), ("t26-abh-vibhanga-anu", {"6b*a": ""})]),
    ("24_AbhiT_Pancapakarana.pdf", [("t27-abh-pancapakarana-mula", {p: "" for p in _PANCA}),
                                    ("t28-abh-pancapakarana-anu", {p + "*a": "" for p in _PANCA})]),
    ("25_VsmT_Visuddhimagga_1.pdf", [("t29-visuddhimagga-mahatika-1", {"pc": "1"})]),
    ("26_VsmT_Visuddhimagga_2.pdf", [("t30-visuddhimagga-mahatika-2", {"pd": "2"})]),
]
VOLUMES = VOLUMES + TIKA_VOLUMES


def prefix_of(file_id):
    """The key of a VRI file in VOLUMES: its first two letters, with "*a" when its name ends in "a"
    after its number (6a0a → 6a*a)."""
    return file_id[:2] + ("*a" if re.search(r"\da$", file_id) else "")

HEADER = re.compile(r"(?:^|\s)(\d{1,4})\s*$|^(\d{1,4})\s")
NEAR = 3   # sheets around a number where another must agree with its offset


def sheet_texts(pdf):
    """The text of each sheet of the PDF (its transcription)."""
    text = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, errors="replace").stdout
    sheets = text.split("\f")
    if sheets and not sheets[-1].strip():
        sheets = sheets[:-1]
    return sheets


def header_numbers(pdf, sheets=None):
    """The number of each sheet's header (None when there is none), from the PDF's text."""
    sheets = sheet_texts(pdf) if sheets is None else sheets
    out = []
    for sheet in sheets:
        n = None
        for line in [l.strip() for l in sheet.splitlines() if l.strip()][:2]:
            m = HEADER.search(line)
            if m:
                n = int(m.group(1) or m.group(2))
                break
        out.append(n if n and n < 1500 else None)
    return out


def pages_of(nums):
    """Sheet index → printed page, for the numbers confirmed by a nearby sheet, and the unnumbered
    sheets between two confirmed ones at the same offset. Split into runs where the numbers start
    again (a PDF of two books)."""
    kept = {}
    for i, n in enumerate(nums):
        if n is None:
            continue
        if any(0 < abs(j - i) <= NEAR and j < len(nums) and nums[j] is not None and j - nums[j] == i - n
               for j in range(i - NEAR, i + NEAR + 1)):
            kept[i] = n
    order = sorted(kept)
    for a, b in zip(order, order[1:]):
        if b - a > 1 and b - kept[b] == a - kept[a]:
            for i in range(a + 1, b):
                kept[i] = kept[a] + (i - a)
    runs, run = [], {}
    for i in sorted(kept):
        if run and kept[i] < max(run.values()) - 20:   # the numbers start again: another book
            runs.append(run)
            run = {}
        run[i] = kept[i]
    if run:
        runs.append(run)
    # the opening page of a book, a volume or a part prints no number: an unnumbered sheet right
    # before a numbered one, after a gap in the numbers (page 1 before 2; 233 before 234; 69 before
    # 70 after 67, the blank 68 not scanned) takes the number before it, when no sheet has it
    for run in runs:
        for i in sorted(run):
            n = run[i]
            before = [run[j] for j in run if j < i]
            if (n > 1 and i > 0 and i - 1 not in run and nums[i - 1] is None
                    and (not before or max(before) < n - 1) and n - 1 not in run.values()):
                run[i - 1] = n - 1
    return runs


def largest_images(pdf):
    """Sheet (1-based) → the number, among that sheet's images, of the largest one."""
    listing = subprocess.run(["pdfimages", "-list", pdf], capture_output=True, text=True).stdout.splitlines()[2:]
    best = {}
    for line in listing:
        f = line.split()
        if len(f) < 5 or f[2] != "image":
            continue
        sheet, num, area = int(f[0]), int(f[1]), int(f[3]) * int(f[4])
        if sheet not in best or area > best[sheet][1]:
            best[sheet] = (num, area)
    return {s: n for s, (n, _) in best.items()}


BATCH = 24   # sheets read by one call of pdfimages: one call per sheet opens the PDF each time (3× slower)


def extract(job):
    """Writes the scans of a batch of sheets: (pdf, [(sheet (1-based), output path), …]) → [(sheet, zone)]."""
    pdf, sheets = job
    first, last = sheets[0][0], sheets[-1][0]
    done = []
    with tempfile.TemporaryDirectory(dir="/dev/shm" if os.path.isdir("/dev/shm") else None) as tmp:
        # -p puts the sheet in each file's name: x-<sheet>-<image>.<ext>
        subprocess.run(["pdfimages", "-p", "-f", str(first), "-l", str(last), pdf, os.path.join(tmp, "x")], check=True)
        by_sheet = {}
        for name in os.listdir(tmp):
            path = os.path.join(tmp, name)
            sheet = int(name.split("-")[1])
            if sheet not in by_sheet or os.path.getsize(path) > os.path.getsize(by_sheet[sheet]):
                by_sheet[sheet] = path   # the largest image of the sheet: its scan
        for sheet, out in sheets:
            if sheet not in by_sheet:
                continue
            im = Image.open(by_sheet[sheet]).convert("L")
            im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
            # the four greys of the source (2 bits), as the root scans have them: a quarter of the size
            im = im.point(lambda v: min(255, round(v / 85) * 85)).convert("P", palette=Image.ADAPTIVE, colors=4)
            im.save(out, optimize=True, bits=2)
            try:
                z = zone(out)
            except Exception:
                z = None
            done.append((sheet, z))
    return done


# The Burmese number in the header of a scan, read from the shape of its digits (scans/glyphs.py)
# with templates learnt from these scans (digit_templates.json, written by --train): of the groups
# of strokes at either end of the header that read as digits, the number nearest the expected one.
TEMPLATES = HERE / "digit_templates.json"
DIGIT_DISTANCE = 4.0   # the largest distance of a stroke to its digit's template
_reader = None


def read_header(job):
    """(sheet, path, expected number[, largest distance]) → (sheet, number read or None)."""
    global _reader
    sheet, path, expected = job[:3]
    limit = job[3] if len(job) > 3 else DIGIT_DISTANCE
    if _reader is None:
        _reader = glyphs.Reader(json.loads(TEMPLATES.read_text(encoding="utf-8")))
    try:
        groups, _ = glyphs.candidates(path)
    except Exception:
        return sheet, None
    best = None
    for strokes in groups.values():
        if not strokes or len(strokes) > 3:
            continue
        digits = [_reader.classify(t) for t in strokes]
        if all(distance < limit for _, distance, _ in digits):
            n = int("".join(d for d, _, _ in digits))
            if abs(n - expected) <= SHIFT and (best is None or abs(n - expected) < abs(best - expected)):
                best = n
    return sheet, best


SHIFT = 30   # the largest shift between a transcription and the scan beside it
WEAK_DISTANCE = 7.0   # a looser reading, taken only where it gives one of the two shifts around
AGREE = 2    # readings among the 4 readable sheets on each side that must share a shift


def settle(trans, shift, weak):
    """The sheets left without a shift between two different ones (a before, b after): their loose
    readings (weak: sheet → number) that give a or b place the change; the sheets up to the last
    that reads a take a, from the first that reads b on take b, when the first comes before the
    second."""
    order = sorted(trans)
    k = 0
    while k < len(order):
        if shift[order[k]] is not None:
            k += 1
            continue
        j = k
        while j < len(order) and shift[order[j]] is None:
            j += 1
        gap = order[k:j]
        a = shift[order[k - 1]] if k else None
        b = shift[order[j]] if j < len(order) else None
        read = {s: weak[s] - trans[s] for s in gap if weak.get(s) is not None}
        last_a = max([s for s, d in read.items() if d == a], default=None)
        first_b = min([s for s, d in read.items() if d == b], default=None)
        if last_a is not None and first_b is not None and last_a >= first_b:
            k = j
            continue
        for s in gap:
            if last_a is not None and s <= last_a:
                shift[s] = a
            elif first_b is not None and s >= first_b:
                shift[s] = b
        k = j
    return shift


def shifts(trans, headers):
    """Sheet → the shift of its scan from its transcription (scan number − transcription number),
    or None where it cannot be told. In some PDFs a stretch of scans is set beside the
    transcription of another page (+1 over a whole volume, −9 from a page on, …): a shift read on a
    sheet counts when AGREE of its neighbours read the same; a sheet takes the shift confirmed
    before and after it when both are the same, and the one of its side at the start or end; between
    two different shifts, a sheet without a confirmed reading of its own is left out."""
    order = sorted(trans)
    reads = [(s, headers[str(s)] - trans[s]) for s in order
             if headers.get(str(s)) is not None and abs(headers[str(s)] - trans[s]) <= SHIFT]
    confirmed = {}
    for k, (s, d) in enumerate(reads):
        near = reads[max(0, k - 4):k] + reads[k + 1:k + 5]
        if sum(1 for _, e in near if e == d) >= AGREE:
            confirmed[s] = d
    if not confirmed:
        return {s: 0 for s in order}
    marks = sorted(confirmed)
    out = {}
    for s in order:
        if s in confirmed:
            out[s] = confirmed[s]
            continue
        before = [m for m in marks if m < s]
        after = [m for m in marks if m > s]
        a = confirmed[before[-1]] if before else None
        b = confirmed[after[0]] if after else None
        out[s] = a if b is None else b if a is None else a if a == b else None
    return out


def number_side(job):
    """(sheet, path) → (sheet, the side of the header that holds the number: left, right or None)."""
    global _reader
    sheet, path = job
    if _reader is None:
        _reader = glyphs.Reader(json.loads(TEMPLATES.read_text(encoding="utf-8")))
    try:
        return sheet, glyphs.number_side(path, _reader)
    except Exception:
        return sheet, None


NEIGHBOUR = 2   # how far a scan that is not its page's may be from it, to be taken as that other page


def recheck(pages, sides, loose):
    """The number of an even page is on the left of its header, of an odd one on the right. A page
    whose number stands on the other side is another page: when its loose reading (loose: page →
    number) is a page at most NEIGHBOUR away with the parity of that side (a leaf scanned twice, two
    leaves swapped), it becomes that page, or is left out when that page has its own scan; else it
    is kept and listed. Returns (pages, moved {from: to}, dropped, doubtful)."""
    moved, doubtful = {}, []
    for n, s in pages.items():
        side = sides.get(str(s))
        if side is None or side == ("left" if n % 2 == 0 else "right"):
            continue
        r = loose.get(n)
        if r is not None and r != n and abs(r - n) <= NEIGHBOUR and (r % 2 == 0) == (side == "left"):
            moved[n] = r
        else:
            doubtful.append(n)
    out = {n: s for n, s in pages.items() if n not in moved}
    dropped = []
    for n, r in sorted(moved.items()):
        if r in out:
            dropped.append(n)
        else:
            out[r] = pages[n]
    return dict(sorted(out.items())), moved, dropped, doubtful


BLANK_INK = 0.0008   # a scan with less ink than this (in a fourth of its size) is blank
BLANK_TEXT = 300     # characters of a transcription that make its page one of text


def straighten_sheet(job):
    """(sheet, path) → (sheet, skew, rotated, blank, zone if rotated): the sheet straightened in its
    file when askew (scans/deskew.py)."""
    sheet, path = job
    angle, turned = deskew.deskew_file(path)
    with Image.open(path) as im:
        small = im.convert("L").reduce(4)
    ink = sum(small.histogram()[:128]) / (small.width * small.height)
    z = None
    if turned:
        try:
            z = zone(path)
        except Exception:
            z = None
    return sheet, angle, turned, ink < BLANK_INK, z


def build_pdf(source, pdf_name, folders, workers):
    """Extracts the sheets of a PDF that are not in the cache yet, reads their headers, and lays out
    its folders: each page a hard link to its sheet in the cache, named by the number of the scan."""
    pdf = os.path.join(source, pdf_name)
    texts = sheet_texts(pdf)
    runs = pages_of(header_numbers(pdf, texts))
    if len(runs) != len(folders):
        raise SystemExit(f"{pdf_name}: {len(runs)} runs of page numbers, {len(folders)} folders expected")
    images = largest_images(pdf)
    cache = CACHE / pathlib.Path(pdf_name).stem
    cache.mkdir(parents=True, exist_ok=True)
    sheet_file = lambda s: cache / f"S{s:04d}.png"
    zone_file, header_file = cache / "_zones.json", cache / "_headers.json"
    zones = json.loads(zone_file.read_text(encoding="utf-8")) if zone_file.exists() else {}
    wanted = sorted(s for s in {i + 1 for run in runs for i in run} if s in images and not sheet_file(s).exists())
    jobs = [(pdf, [(s, str(sheet_file(s))) for s in wanted[k:k + BATCH]]) for k in range(0, len(wanted), BATCH)]
    with ProcessPoolExecutor(workers) as ex:
        for batch in ex.map(extract, jobs):
            zones.update({str(s): z for s, z in batch if z})
    # each sheet once: straightened when askew (its zone measured again), and whether its scan is
    # blank (a few of the PDFs' images are empty beside a page of text)
    skew_file = cache / "_skew.json"
    checked = json.loads(skew_file.read_text(encoding="utf-8")) if skew_file.exists() else {}
    todo = [(s, str(sheet_file(s))) for s in sorted({i + 1 for run in runs for i in run})
            if sheet_file(s).exists() and str(s) not in checked]
    if todo:
        with ProcessPoolExecutor(workers) as ex:
            for s, angle, turned, blank, z in ex.map(straighten_sheet, todo, chunksize=16):
                checked[str(s)] = {"angle": angle, "turned": turned, "blank": blank}
                if turned:
                    if z:
                        zones[str(s)] = z
                    else:
                        zones.pop(str(s), None)
        skew_file.write_text(json.dumps(checked), encoding="utf-8")
    zone_file.write_text(json.dumps(zones), encoding="utf-8")
    # the readings are kept with the templates they were made with
    stamp = hashlib.sha256(TEMPLATES.read_bytes()).hexdigest()[:16] if TEMPLATES.exists() else ""
    kept = json.loads(header_file.read_text(encoding="utf-8")) if header_file.exists() else {}
    headers = kept.get("headers", {}) if kept.get("templates") == stamp else {}
    sides = kept.get("sides", {}) if kept.get("templates") == stamp else {}
    expected = {i + 1: n for run in runs for i, n in run.items()}
    todo = [(s, str(sheet_file(s)), expected[s]) for s in sorted(expected) if sheet_file(s).exists() and str(s) not in headers]
    no_side = [(s, str(sheet_file(s))) for s in sorted(expected) if sheet_file(s).exists() and str(s) not in sides]
    if stamp and (todo or no_side):
        with ProcessPoolExecutor(workers) as ex:
            headers.update({str(s): n for s, n in ex.map(read_header, todo, chunksize=16)})
            sides.update({str(s): side for s, side in ex.map(number_side, no_side, chunksize=16)})
        header_file.write_text(json.dumps({"templates": stamp, "headers": headers, "sides": sides}), encoding="utf-8")
    report = []
    for run, (folder, _) in zip(runs, folders):
        target = OUT / folder
        target.mkdir(parents=True, exist_ok=True)
        trans = {i + 1: n for i, n in run.items() if sheet_file(i + 1).exists()}
        # a sheet whose PDF holds no scan (only the transcription: a few indexes, a few pages) is a
        # page missing from the scan, as a leaf the scan does not have
        no_scan = sorted(n for i, n in run.items() if not sheet_file(i + 1).exists())
        shift = shifts(trans, headers) if stamp else {s: 0 for s in trans}
        loose = [(s, str(sheet_file(s)), trans[s], WEAK_DISTANCE) for s in trans if shift[s] is None]
        if loose:
            with ProcessPoolExecutor(workers) as ex:
                shift = settle(trans, shift, dict(ex.map(read_header, loose, chunksize=4)))
        pages, duplicates, uncertain = {}, [], []
        # a blank scan beside a page of text is no scan of that page
        blank_scan = sorted(trans[s] for s in trans
                            if checked.get(str(s), {}).get("blank") and len(texts[s - 1].strip()) > BLANK_TEXT)
        trans = {s: n for s, n in trans.items() if n not in blank_scan}
        for s in sorted(trans):
            if shift[s] is None:
                uncertain.append(trans[s])
                continue
            n = trans[s] + shift[s]
            if n < 1 or n in pages:
                duplicates.append(n)
                continue
            pages[n] = s
        moved, dropped, doubtful = {}, [], []
        if stamp:
            wrong = [(n, str(sheet_file(s)), n, WEAK_DISTANCE) for n, s in pages.items()
                     if sides.get(str(s)) not in (None, "left" if n % 2 == 0 else "right")]
            with ProcessPoolExecutor(workers) as ex:
                loose = dict(ex.map(read_header, wrong, chunksize=4)) if wrong else {}
            pages, moved, dropped, doubtful = recheck(pages, sides, loose)
        for png in target.glob("[0-9][0-9][0-9][0-9].png"):
            png.unlink()
        for n, s in pages.items():
            os.link(sheet_file(s), target / f"{n:04d}.png")
        last = max(pages)
        missing = [n for n in range(1, last + 1) if n not in pages]
        stretches, run_start = [], None   # the stretches of pages whose scan is shifted
        for n in sorted(pages):
            d = shift[pages[n]]
            if stretches and stretches[-1][2] == d and stretches[-1][1] >= n - 3:
                stretches[-1][1] = n
            elif d:
                stretches.append([n, n, d])
        read = {n: headers.get(str(s)) for n, s in pages.items()}
        agree = sum(1 for n, r in read.items() if r == n)
        differ = sorted(n for n, r in read.items() if r is not None and r != n)
        (target / "_pages.json").write_text(json.dumps({
            "source": pdf_name, "pages": {f"{n:04d}": s for n, s in sorted(pages.items())},
            # the page each sheet's transcription is of (the numbers of the PDF's text)
            "transcription": {f"{n:04d}": i + 1 for i, n in sorted(run.items(), key=lambda p: p[1])},
            "missing_numbers": missing, "duplicates": duplicates, "without_scan": no_scan, "blank_scan": blank_scan,
            "straightened": {f"{n:04d}": checked[str(s)]["angle"] for n, s in sorted(pages.items())
                             if checked.get(str(s), {}).get("turned")},
            "uncertain": uncertain, "shifted": [st for st in stretches if st[2]],
            "moved": {str(a): b for a, b in moved.items()}, "dropped": dropped, "side_doubtful": doubtful,
            "headers": {"agree": agree, "differ": differ, "unread": len(pages) - agree - len(differ)}}),
            encoding="utf-8")
        (target / "_zones.json").write_text(json.dumps(
            {f"{n:04d}": zones[str(s)] for n, s in sorted(pages.items()) if str(s) in zones}), encoding="utf-8")
        report.append(f"{folder}: {len(pages)} pages, 1–{last}, missing {len(missing)}"
                      f"{' ' + str(missing[:10]) if missing else ''}; no scan in the PDF {len(no_scan)};"
                      f" blank scan {blank_scan}; straightened"
                      f" {sum(1 for s in pages.values() if checked.get(str(s), {}).get('turned'))};"
                      f" shifted {[st for st in stretches if st[2]][:4]}; uncertain {uncertain[:6]};"
                      f" duplicates {duplicates[:6]}; moved {moved}; dropped {dropped}; side doubtful {doubtful};"
                      f" headers: {agree} agree, {len(differ)} differ {differ[:6]}")
    return report


def train(source):
    """Learns the digit templates from the cached scans: first from every sheet, taking its
    transcription's number as the number of its scan (true of most), then again from the sheets
    whose scan the first templates read as that number."""
    pairs = []
    for pdf_name, _ in VOLUMES:
        if not os.path.exists(os.path.join(source, pdf_name)):
            continue
        runs = pages_of(header_numbers(os.path.join(source, pdf_name)))
        cache = CACHE / pathlib.Path(pdf_name).stem
        pairs += [(cache / f"S{i + 1:04d}.png", n) for run in runs for i, n in run.items()
                  if (cache / f"S{i + 1:04d}.png").exists()]
    random.seed(1)
    pairs = random.sample(pairs, min(4000, len(pairs)))

    def learn(chosen):
        samples = collections.defaultdict(list)
        with ProcessPoolExecutor(os.cpu_count() or 2) as ex:
            for (path, n), (groups, _) in zip(chosen, ex.map(glyphs.candidates, [p for p, _ in chosen], chunksize=16)):
                for strokes in groups.values():
                    if len(strokes) == len(str(n)):
                        for t, d in zip(strokes, str(n)):
                            samples[d].append(t)
        TEMPLATES.write_text(json.dumps(glyphs.learn(samples)), encoding="utf-8")
        return {d: len(v) for d, v in sorted(samples.items())}

    print("first pass:", learn(pairs))
    global _reader
    _reader = None
    with ProcessPoolExecutor(os.cpu_count() or 2) as ex:
        read = list(ex.map(read_header, [(k, str(p), n) for k, (p, n) in enumerate(pairs)], chunksize=16))
    agreeing = [pairs[k] for k, r in read if r == pairs[k][1]]
    print(f"second pass, from {len(agreeing)} of {len(pairs)} sheets:", learn(agreeing))


def write_index():
    idx = {"files": {}, "errata": {}, "folders": {}}
    prefixes = {}
    for _, folders in VOLUMES:
        for folder, held in folders:
            if not (OUT / folder / "_pages.json").exists():
                continue
            rec = json.loads((OUT / folder / "_pages.json").read_text(encoding="utf-8"))
            idx["folders"][folder] = {"missing": rec["missing_numbers"],
                                      "lastPage": max(int(k) for k in rec["pages"])}
            for prefix, volume in held.items():
                prefixes.setdefault(prefix, {})[volume] = folder
    texts = ROOT / "public" / "text"
    for path in sorted(texts.glob("*.txt")):
        f = path.stem
        volumes = prefixes.get(prefix_of(f))
        if not volumes or f[:1] == ".":
            continue
        text = path.read_text(encoding="utf-8")
        marks = [(m.group(1), int(m.group(2))) for m in re.finditer(r"<pb M=(\d*)\.(\d+)/>", text)]
        if not marks:
            continue
        own = {v: c for v, c in volumes.items() if any(m[0] == v for m in marks)}
        if not own:
            continue
        idx["files"][f] = {"volumes": own, "marks": [f"{v}.{n}" for v, n in marks]}
        e = errata(marks)
        if e:
            idx["errata"][f] = {str(i): n for i, n in sorted(e.items())}
    (OUT / "vri_index.json").write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")
    print(f"vri_index.json: {len(idx['files'])} texts, {len(idx['folders'])} folders, errata in {len(idx['errata'])} texts")


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    source, wanted = sys.argv[1], set(sys.argv[2:])
    if "--train" in wanted:
        train(source)
        return
    OUT.mkdir(parents=True, exist_ok=True)
    workers = os.cpu_count() or 2
    for pdf_name, folders in VOLUMES:
        if wanted and not wanted & {f for f, _ in folders}:
            continue
        if not os.path.exists(os.path.join(source, pdf_name)):
            continue   # a PDF of the other folder (commentaries or subcommentaries)
        for line in build_pdf(source, pdf_name, folders, workers):
            print(line, flush=True)
    write_index()


if __name__ == "__main__":
    main()
