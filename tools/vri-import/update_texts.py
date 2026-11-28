"""Update the app's mūla, aṭṭhakathā, ṭīkā and anuṭīkā texts from the VRI Tipitaka XML.

Source: github.com/VipassanaTech/tipitaka-xml, folder "deva" (the Devanagari master; it keeps
the abbreviation sign ॰ that the app uses, which the Roman and Sinhala exports replace with
a plain dot).

The app splits every VRI book into several files (public/text/<id>.txt, one per chapter or
vagga), and the tree, links and bookmarks depend on that split. The split is kept by using
the current files as reference:
  1. every VRI book is converted to the app's line format (convert.mjs);
  2. every current app file is matched to the VRI book that contains its lines, and the files
     of a book are ordered by where their text appears in it (the tree may interleave, e.g. a
     ṭīkā and its anuṭīkā kept by VRI in one book);
  3. old and new text of each book are aligned line by line, and each file is cut at the
     place where it started before.
Anya texts (tree key "fe") are left untouched.

Usage:
  python3 update_texts.py VRI_DEVA_DIR [--write]
Without --write it only reports what would change.
"""
import collections, difflib, json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "..", "public")
TEXT = os.path.join(APP, "text")
CATEGORIES = {"fm": "mula", "fa": "atta", "ft": "tika", "fta": "anutika", "fe": "anya"}
SCOPE = {"mula", "atta", "tika", "anutika"}


def read(path):
    return open(path, encoding="utf-8").read().replace("\r", "").rstrip("\n").split("\n")


def tree_files():
    """App file ids in tree order, with their category."""
    tree = json.load(open(os.path.join(APP, "json", "full-tree.json")))
    order, cat = [], {}
    def walk(n):
        for k, c in CATEGORIES.items():
            if k in n and n[k] not in cat:
                cat[n[k]] = c
                order.append(n[k])
        for ch in n.get("c", []):
            walk(ch)
    for top in tree:
        walk(top)
    return order, cat


def match_books(new_dir, order, cat):
    """App file → VRI book whose lines it shares most (long lines only)."""
    where = collections.defaultdict(set)
    for f in os.listdir(new_dir):
        for line in read(os.path.join(new_dir, f)):
            if len(line) > 40:
                where[line].add(f)
    book, last = {}, {}
    for fid in order:
        lines = [l for l in read(os.path.join(TEXT, f"{fid}.txt")) if len(l) > 40]
        votes = collections.Counter(b for l in lines for b in where.get(l, ()))
        best, n = votes.most_common(1)[0] if votes else (None, 0)
        if lines and n / len(lines) >= 0.5:
            book[fid] = last[cat[fid]] = best
        else:   # short file without comparable lines: the book of the previous file of its category
            book[fid] = last.get(cat[fid])
    return book


def text_order(new_lines, fids):
    """Files ordered by where their text appears in the new book."""
    pos = {l: i for i, l in enumerate(new_lines) if len(l) > 30}
    keyed, last = [], -1
    for k, f in enumerate(fids):
        ps = [pos[l] for l in read(os.path.join(TEXT, f"{f}.txt")) if l in pos]
        last = min(ps) if ps else last + 0.001
        keyed.append((last, k, f))
    return [f for _, _, f in sorted(keyed)]


def split(book_lines, fids):
    """Cut the new book into the files fids, at the places where they started in the old text."""
    old, starts = [], []
    for f in fids:
        starts.append(len(old))
        old += read(os.path.join(TEXT, f"{f}.txt"))
    ops = difflib.SequenceMatcher(None, old, book_lines, autojunk=False).get_opcodes()
    def new_index(i):
        for op, i1, i2, j1, j2 in ops:
            if i1 <= i < i2:
                return j1 + (i - i1) if op == "equal" else j1
        return len(book_lines)
    cuts = [new_index(s) for s in starts]
    if cuts[0] != 0 or any(a >= b for a, b in zip(cuts, cuts[1:])):
        raise SystemExit(f"cut points not increasing: {fids[0]}…: {cuts}")
    changed = sum(max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in ops if op != "equal")
    parts = {f: book_lines[a:b] for f, a, b in zip(fids, cuts, cuts[1:] + [len(book_lines)])}
    return parts, len(old), changed


def main():
    deva, write = sys.argv[1], "--write" in sys.argv
    order, cat = tree_files()
    with tempfile.TemporaryDirectory() as new_dir:
        subprocess.run(["node", os.path.join(HERE, "convert.mjs"), deva, new_dir], check=True)
        book = match_books(new_dir, order, cat)
        groups = collections.OrderedDict()
        for fid in order:
            if cat[fid] in SCOPE:
                groups.setdefault(book[fid], []).append(fid)
        if None in groups:
            raise SystemExit(f"files without a VRI book: {groups[None]}")
        total_old = total_changed = written = 0
        report = []
        for b, fids in groups.items():
            new_lines = read(os.path.join(new_dir, b))
            parts, n_old, changed = split(new_lines, text_order(new_lines, fids))
            total_old += n_old
            total_changed += changed
            report.append((b, len(fids), n_old, len(new_lines), changed))
            if write:
                for f, lines in parts.items():
                    with open(os.path.join(TEXT, f"{f}.txt"), "w", encoding="utf-8", newline="\n") as out:
                        out.write("\n".join(lines) + "\n")
                    written += 1
    by_cat = collections.Counter(cat[f] for fs in groups.values() for f in fs)
    print(f"{len(groups)} VRI books → {sum(by_cat.values())} app files {dict(by_cat)}")
    print(f"lines {total_old}, changed {total_changed} ({100 * total_changed / total_old:.2f} %)")
    for b, nf, no, nn, ch in sorted(report, key=lambda r: -r[4])[:10]:
        print(f"   {b:22} files {nf:3}  lines {no:6} → {nn:6}  changed {ch}")
    print(f"written: {written} files" if write else "dry run (use --write to update the files)")


if __name__ == "__main__":
    main()
