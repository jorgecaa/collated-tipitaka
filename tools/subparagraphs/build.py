"""Sub-paragraph numbers of the reader's lines, counted as the VRI XML counts them.

A VRI paragraph (<p n="193">) is followed by <p> without a number until the next number or
heading: they are its sub-paragraphs, 193.1 (the numbered <p>), 193.2, … The reader's lines come
from those <p> (tools/vri-import/convert.mjs), but not always one to one: the reader has split a
few, and keeps the <trailer> lines; so the count is taken from the XML and carried to the lines:

  1. every VRI book is converted with its count (convert.mjs here, lines.subs);
  2. the reader's files are matched to their books as tools/vri-import/update_texts.py does;
  3. the reader's lines of a book are aligned with the book's lines: a line equal to one of the
     book, or the most similar line of a changed stretch (difflib ratio >= MIN_RATIO), takes its
     count; any other line has none (a piece of a <p> the reader split, a line not in the XML).

Writes public/subparagraphs/<fileId>.json: [count of each line, 0 for none]. The reader adds the
paragraph number of the line (the last numbered line before it) and shows "193.2".

Usage:  python3 tools/subparagraphs/build.py VRI_DEVA_DIR
(the "deva" folder of github.com/VipassanaTech/tipitaka-xml, the source of public/text/)
"""
import collections, difflib, json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "vri-import"))
import update_texts as ut  # noqa: E402

OUT = os.path.join(HERE, "..", "..", "public", "subparagraphs")
MIN_RATIO = 0.5
MIN_EQUAL = 0.8   # a file whose lines are less than this share equal to its book's gets no numbers


def plain(line):
    return re.sub(r"<[^>]*>", "", line.split(":")[-1])


def align(app, book, subs):
    """The count of each line of app (lines of the reader) from book (lines of the XML)."""
    out = [0] * len(app)
    equal = 0
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, app, book, autojunk=False).get_opcodes():
        if op == "equal":
            out[i1:i2] = subs[j1:j2]
            equal += i2 - i1
        elif op == "replace":
            j = j1   # in order: each line of the book given once
            for i in range(i1, i2):
                best, at = 0, None
                for k in range(j, j2):
                    r = difflib.SequenceMatcher(None, plain(app[i]), plain(book[k]), autojunk=False).ratio()
                    if r > best:
                        best, at = r, k
                if at is not None and best >= MIN_RATIO:
                    out[i] = subs[at]
                    j = at + 1
    return out, equal


def main():
    deva = sys.argv[1]
    order, cat = ut.tree_files()
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as new_dir:
        subprocess.run(["node", os.path.join(HERE, "convert.mjs"), deva, new_dir], check=True)
        txt_dir = os.path.join(new_dir, "txt")
        os.makedirs(txt_dir)
        for f in os.listdir(new_dir):
            if f.endswith(".txt"):
                os.rename(os.path.join(new_dir, f), os.path.join(txt_dir, f))
        book = ut.match_books(txt_dir, order, cat)
        groups = collections.OrderedDict()
        for fid in order:
            groups.setdefault(book[fid], []).append(fid)
        written, skipped, numbered, lost = 0, [], 0, 0
        for b, fids in groups.items():
            if b is None:
                skipped += fids
                continue
            book_lines = ut.read(os.path.join(txt_dir, b))
            subs = json.load(open(os.path.join(new_dir, "subs", b + ".json")))
            for fid in ut.text_order(book_lines, fids):
                app = ut.read(os.path.join(ut.TEXT, f"{fid}.txt"))
                counts, equal = align(app, book_lines, subs)
                if not app or equal / len(app) < MIN_EQUAL:
                    skipped.append(fid)
                    continue
                with open(os.path.join(OUT, f"{fid}.json"), "w", encoding="utf-8") as fh:
                    json.dump(counts, fh, separators=(",", ":"))
                written += 1
                numbered += sum(1 for c in counts if c)
                # lines of the reader that come from a numbered paragraph but got no count
                lost += sum(1 for line, c in zip(app, counts) if not c and line.split(":")[0] in ("bod", "gax", "gae", "uni", "ind"))
    for name in os.listdir(OUT):   # files no longer matched
        if name.endswith(".json") and name[:-5] in skipped:
            os.remove(os.path.join(OUT, name))
    print(f"written {written} files, {numbered} numbered lines; body lines without a count: {lost}")
    print(f"without numbers ({len(skipped)}): {' '.join(skipped[:40])}{' …' if len(skipped) > 40 else ''}")


if __name__ == "__main__":
    main()
