"""The translations shown under each paragraph of the reader, from E-Piṭaka (epitaka.org).

E-Piṭaka (github.com/dhammanana/epitaka.org; its data in the releases of
github.com/dhammanana/epitaka_app) translates the VRI text sentence by sentence,
with AI drawing on published translations, and keeps:
  epitaka.db          sentences(book_id, para_id, line_id, pali): the VRI text, one paragraph
                      (para_id) per <p> of a VRI book (books.vri_id, e.g. s0101m.mul)
  epitaka_<lang>.db   sentences(book_id, para_id, line_id, translation)
Both come zipped (epitaka.zip, epitaka_<lang>.zip); unzip them into one folder.

A paragraph of E-Piṭaka is a line of the reader's files (public/text/<fileId>.txt), but the
reader splits the VRI books into files of its own and its text may differ a little, so the
two are matched by their text (Roman, without notes, numbers and punctuation; app-keys.mjs):
  1. each file goes with the book that has most of its long lines;
  2. its lines are aligned with that book's paragraphs (difflib): equal lines are paired, and
     in a run of changed lines of the same length on both sides, each pair whose texts are
     at least SIMILAR alike (by words).
A line gets the translation of its paragraph: its sentences' translations joined by a space.

Output (not committed): OUT/<lang>/<fileId>.json
= {"<line>": "<translation>", …} (1-based lines, those with a translation; E-Piṭaka's <b> and <i>
marks are kept, and the reader shows only those as marks), served by the
reader's server as /translations/<lang>/<fileId>.json. OUT is server-data/translations.

Usage:
  python3 tools/translations/build.py EPITAKA_DIR LANG [LANG …] [--out OUT]
"""
import argparse, collections, difflib, json, os, re, sqlite3, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "..")
DEFAULT_OUT = os.path.join(APP, "server-data", "translations")
LETTERS = re.compile(r"[a-zāīūṅñṭḍṇḷṃ]+")
LONG = 40        # characters: lines this long are distinctive enough to place a file in a book
# lines are equal when their letters are: the two texts do not always divide words alike
# ("vaṇṇāvaṇṇo ti" / "vaṇṇāvaṇṇoti")
joined = lambda k: k.replace(" ", "")
SIMILAR = 0.8    # difflib ratio for a changed line to keep its paragraph


def key(pali):
    """The comparison key of E-Piṭaka's Pāli: as app-keys.mjs, its notes [ … ] and its marks
    (<b>…</b> in the commentaries, which may stand inside a word) removed."""
    pali = re.sub(r"\[[^\]]*\]", " ", re.sub(r"<[^>]*>", "", pali))
    return " ".join(LETTERS.findall(pali.lower().replace("ṁ", "ṃ")))


def app_keys():
    out = subprocess.run(["node", os.path.join(HERE, "app-keys.mjs")], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def epitaka_books(db):
    """book_id → [(para_id, key)], in order."""
    books = collections.defaultdict(dict)
    for book, para, pali in db.execute("SELECT book_id, para_id, pali FROM sentences ORDER BY book_id, para_id, line_id"):
        books[book].setdefault(para, []).append(pali or "")
    return {b: [(p, key(" ".join(s))) for p, s in sorted(paras.items())] for b, paras in books.items()}


def place_files(files, books):
    """fileId → book_id: the book holding most of the file's long lines."""
    where = collections.defaultdict(set)
    for book, paras in books.items():
        for _, k in paras:
            if len(k) >= LONG:
                where[joined(k)].add(book)
    placed = {}
    for fid, keys in files.items():
        votes = collections.Counter(b for k in keys if len(k) >= LONG for b in where.get(joined(k), ()))
        if votes:
            placed[fid] = votes.most_common(1)[0][0]
    return placed


def similar(x, y):
    """Whether two changed lines are the same paragraph: their words (not letters, which is slow
    for long paragraphs) at least SIMILAR alike, the cheap upper bounds tried first."""
    m = difflib.SequenceMatcher(None, x.split(), y.split(), autojunk=False)
    return m.real_quick_ratio() >= SIMILAR and m.quick_ratio() >= SIMILAR and m.ratio() >= SIMILAR


def window(keys, paras):
    """The part of the book the file is in: from a little before its first long line found in
    the book to a little after its last one (difflib over a whole book is too slow)."""
    pos = collections.defaultdict(list)
    for j, (_, k) in enumerate(paras):
        if len(k) >= LONG:
            pos[joined(k)].append(j)
    found = sorted(j for k in keys if len(k) >= LONG for j in pos.get(joined(k), ()))
    if not found:
        return paras
    # the middle of the found places: repeated lines elsewhere in the book do not widen it much
    lo, hi = found[len(found) // 10], found[-1 - len(found) // 10]
    margin = len(keys) + 20
    return paras[max(0, lo - margin):hi + margin]


def align(keys, paras):
    """line (1-based) → para_id."""
    paras = window(keys, paras)
    a, b = keys, [k for _, k in paras]
    out = {}
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, [joined(k) for k in a], [joined(k) for k in b],
                                                       autojunk=False).get_opcodes():
        if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
            for i, j in zip(range(i1, i2), range(j1, j2)):
                if not a[i]:
                    continue
                if tag == "equal" or similar(a[i], b[j]):
                    out[i + 1] = paras[j][0]
    return out


def translations(path):
    """(book_id, para_id) → the paragraph's translation."""
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    paras = collections.defaultdict(list)
    for book, para, text in db.execute("SELECT book_id, para_id, translation FROM sentences "
                                       "WHERE translation IS NOT NULL AND translation != '' ORDER BY book_id, para_id, line_id"):
        paras[(book, para)].append(text.strip())
    return {k: " ".join(v) for k, v in paras.items()}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("epitaka")
    ap.add_argument("langs", nargs="+")
    ap.add_argument("--out", default=DEFAULT_OUT)
    args = ap.parse_args()

    files = app_keys()
    books = epitaka_books(sqlite3.connect(f"file:{os.path.join(args.epitaka, 'epitaka.db')}?mode=ro", uri=True))
    placed = place_files(files, books)
    lines_of = {fid: align(files[fid], books[book]) for fid, book in placed.items()}
    text_lines = sum(1 for keys in files.values() for k in keys if k)
    matched = sum(len(m) for m in lines_of.values())
    print(f"{len(placed)} of {len(files)} files placed in {len(set(placed.values()))} of {len(books)} E-Piṭaka books; "
          f"{matched} of {text_lines} lines with text matched to a paragraph")

    for lang in args.langs:
        trans = translations(os.path.join(args.epitaka, f"epitaka_{lang}.db"))
        out_dir = os.path.join(args.out, lang)
        os.makedirs(out_dir, exist_ok=True)
        files_written = lines_written = 0
        for fid, book in sorted(placed.items()):
            got = {str(line): trans[(book, para)] for line, para in lines_of[fid].items() if (book, para) in trans}
            path = os.path.join(out_dir, f"{fid}.json")
            if not got:
                if os.path.exists(path):
                    os.remove(path)
                continue
            with open(path, "w", encoding="utf-8") as f:
                json.dump(got, f, ensure_ascii=False, separators=(",", ":"))
            files_written += 1
            lines_written += len(got)
        size = sum(os.path.getsize(os.path.join(out_dir, f)) for f in os.listdir(out_dir))
        print(f"{lang}: {lines_written} lines translated in {files_written} files ({size / 1e6:.0f} MB) in {out_dir}")


if __name__ == "__main__":
    sys.exit(main())
