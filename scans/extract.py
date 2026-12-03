"""Extract the scans from the manifest's PDFs and name them by their printed page number.

'read' step (per volume):
  1. pdfimages -png -p → scans/<folder>/_raw/ (the embedded images as they are, no re-rendering)
  2. Read the header number from the digit signatures (glyphs.py)
  3. Segments of constant offset (pdf − printed), counting only readings confirmed by another
     nearby page with the same offset
  4. Report in scans/<folder>/_reading.json and a summary on screen

'name' step (per volume, after reviewing the segment changes):
  moves _raw/ to 0001.png… (printed page), pre-01.png… (before page 1) and post-01.png…
  (back cover), and writes scans/<folder>/_pages.json with the mapping and the missing
  numbers. Pages that are not used go to _discarded/. Then the manual "page_fixes" of the
  manifest are applied (fix_pages.py).

Usage:
  python3 extract.py read [folder…]       (no folders = all)
  python3 extract.py plan [folder…]       (dry run of 'name')
  python3 extract.py name [folder…]
"""
import collections, glob, json, os, pathlib, re, shutil, subprocess, sys
from concurrent.futures import ProcessPoolExecutor

import glyphs

HERE = os.path.dirname(os.path.abspath(__file__))
MAN = json.load(open(os.path.join(HERE, "manifest.json")))
NEIGHBOURHOOD = 3      # pages on each side that can confirm a reading


def path_of(p):
    return p if p.startswith("/") else os.path.join(MAN["base"], p)


def volume(folder):
    return next(t for t in MAN["volumes"] if t["folder"] == folder)


def pdf_segments(t):
    if "segments" in t:
        return [dict(x) for x in t["segments"]]
    return [{"pdf": t["pdf"], "pdf_pages": t.get("pdf_pages")}]


def extract_segment(pdf, page_range, dest, prefix):
    os.makedirs(dest, exist_ok=True)
    args = ["pdfimages", "-png", "-p"]
    if page_range:
        args += ["-f", str(page_range[0]), "-l", str(page_range[1])]
    subprocess.run(args + [path_of(pdf), os.path.join(dest, prefix)], check=True)
    # pdfimages names files <prefix>-<page>-<n>.png. With one image per page it is renamed
    # to <prefix>-<page>.png; pages with several images are set aside (_multi/).
    by_page = collections.defaultdict(list)
    for f in glob.glob(os.path.join(dest, f"{prefix}-*-*.png")):
        by_page[int(re.search(r"-(\d+)-\d+\.png$", f).group(1))].append(f)
    for page, fs in by_page.items():
        if len(fs) == 1:
            os.rename(fs[0], os.path.join(dest, f"{prefix}-{page:04d}.png"))
        else:
            multi = os.path.join(dest, "_multi")
            os.makedirs(multi, exist_ok=True)
            for f in fs:
                shutil.move(f, multi)


_READER = None


def _read(path):
    global _READER
    if _READER is None:
        _READER = glyphs.Reader()
    try:
        n, _ = _READER.read(path, threshold=5.0)
    except Exception:
        n = None
    return path, n


def segment(readings):
    """readings: {pdf: n|None}. Returns segments [{'from','to','offset','support'}] and discards."""
    read_ok = {p: n for p, n in readings.items() if n}
    confirmed = []
    for p, n in sorted(read_ok.items()):
        d = p - n
        if any(read_ok.get(q) and q - read_ok[q] == d
               for q in range(p - NEIGHBOURHOOD, p + NEIGHBOURHOOD + 1) if q != p):
            confirmed.append((p, d))
    segs = []
    for p, d in confirmed:
        if segs and segs[-1]["offset"] == d:
            segs[-1]["to"] = p
            segs[-1]["support"] += 1
        else:
            segs.append({"from": p, "to": p, "offset": d, "support": 1})
    discarded = len(read_ok) - len(confirmed)
    return segs, discarded


def read(folder):
    t = volume(folder)
    base = os.path.join(HERE, folder)
    raw = os.path.join(base, "_raw")
    report = {"folder": folder, "pdf_segments": []}
    for k, seg in enumerate(pdf_segments(t)):
        prefix = f"t{k}"
        if not glob.glob(os.path.join(raw, f"{prefix}-*.png")):
            extract_segment(seg["pdf"], seg.get("pdf_pages"), raw, prefix)
        files = sorted(glob.glob(os.path.join(raw, f"{prefix}-[0-9][0-9][0-9][0-9].png")))
        with ProcessPoolExecutor(4) as ex:
            res = list(ex.map(_read, files, chunksize=16))
        readings = {int(re.search(r"-(\d{4})\.png$", p).group(1)): n for p, n in res}
        segs, discarded = segment(readings)
        report["pdf_segments"].append({
            "pdf": seg["pdf"], "pages": len(files), "first_pdf": min(readings), "last_pdf": max(readings),
            "read": sum(1 for n in readings.values() if n), "discarded_unconfirmed": discarded,
            "segments": segs, "readings": readings})
    pathlib.Path(base, "_reading.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    for k, a in enumerate(report["pdf_segments"]):
        segs = " | ".join(f"pdf {s['from']}–{s['to']} offset {s['offset']} ({s['support']})"
                          for s in a["segments"])
        print(f"{folder} t{k}: {a['pages']} pages, read {a['read']}, "
              f"unconfirmed {a['discarded_unconfirmed']} :: {segs}")


def _is_colour(path):
    from PIL import Image
    return Image.open(path).mode not in ("L", "1", "LA")


def _missing_cost(missing):
    """Penalises missing numbers that do not fit a scan made sheet by sheet: whole spreads
    (even, next odd) and single even pages (blank left half) are allowed."""
    missing = sorted(missing)
    cost, i = 0, 0
    while i < len(missing):
        n = missing[i]
        if n % 2 == 0 and i + 1 < len(missing) and missing[i + 1] == n + 1:
            i += 2
        elif n % 2 == 0:
            i += 1
        else:
            cost += 3
            i += 1
    return cost


def offsets_per_page(folder, k, segs, pages):
    """Assign an offset to every PDF page of the segment. Pages between two offset segments
    are split by trying every cut point and choosing the cheapest: number side inconsistent
    with parity (10), missing numbers that do not form spreads (3), a page with a number
    moved to the next segment or one without a number left in the previous one (0.5)."""
    reader = glyphs.Reader()
    fixed = {int(p): n for p, n in volume(folder).get("corrections", {}).get(f"t{k}", {}).items()}
    off, decisions = {}, []
    for s in segs:
        for p in range(s["from"], s["to"] + 1):
            off[p] = s["offset"]
    for a, b in zip(segs, segs[1:]):
        between = list(range(a["to"] + 1, b["from"]))
        if not between:
            continue
        paths = {p: os.path.join(HERE, folder, "_raw", f"t{k}-{p:04d}.png") for p in between}
        sides = {p: glyphs.number_side(paths[p], reader) for p in between}
        weak = {p: reader.read(paths[p], threshold=7.0)[0] for p in between}   # less certain reading
        best = None
        for j in range(len(between) + 1):
            cost = 0.0
            nums = []
            for i, p in enumerate(between):
                d = a["offset"] if i < j else b["offset"]
                n = p - d
                nums.append(n)
                if p in fixed:
                    cost += -100 if fixed[p] == n else 100
                elif weak[p]:
                    cost += -4 if weak[p] == n else 1
                if sides[p]:
                    cost += 10 * (sides[p] != ("left" if n % 2 == 0 else "right"))
                    cost += .5 * (i >= j)
                else:
                    cost += .5 * (i < j)
            allnums = [a["to"] - a["offset"]] + nums + [b["from"] - b["offset"]]
            if len(set(allnums)) < len(allnums) or allnums != sorted(allnums):
                cost += 100
            present = set(allnums)
            missing = [n for n in range(allnums[0], allnums[-1]) if n not in present]
            cost += _missing_cost(missing)
            if best is None or cost < best[0]:
                best = (cost, j, nums, missing)
        cost, j, nums, missing = best
        for i, p in enumerate(between):
            off[p] = a["offset"] if i < j else b["offset"]
        decisions.append({"between_pdf": between, "numbers": nums, "sides": [sides[p] for p in between],
                          "weak_reading": [weak[p] for p in between],
                          "missing": missing, "cost": cost})
    # before the first segment and after the last one: offset of the outer segment
    for p in pages:
        if p not in off:
            off[p] = segs[0]["offset"] if p < segs[0]["from"] else segs[-1]["offset"]
    return off, decisions


def plan(folder):
    """Return (assignments, missing, notes). assignments: [(source, target_name|None, reason)].
    target_name None = goes to _discarded/."""
    import transitions
    t = volume(folder)
    base = os.path.join(HERE, folder)
    rep = json.load(open(os.path.join(base, "_reading.json")))
    segments = pdf_segments(t)
    assign, used, notes = [], set(), []
    pre = post = 0
    for k, (seg, rd) in enumerate(zip(segments, rep["pdf_segments"])):
        segs = transitions.clean(rd["segments"])
        lo, hi = seg.get("numbers") or [None, None]
        first_segment, last_segment = k == 0, k == len(segments) - 1
        pages = range(rd["first_pdf"], rd["last_pdf"] + 1)
        offs, decs = offsets_per_page(folder, k, segs, pages)
        notes.extend({"segment": k, **d} for d in decs)
        # back cover: colour images at the end of the last segment
        colour_tail = set()
        if last_segment:
            for p in reversed(pages):
                f = os.path.join(base, "_raw", f"t{k}-{p:04d}.png")
                if os.path.exists(f) and _is_colour(f):
                    colour_tail.add(p)
                else:
                    break
        for p in pages:
            f = os.path.join(base, "_raw", f"t{k}-{p:04d}.png")
            if not os.path.exists(f):
                continue
            if p in colour_tail:
                post += 1
                assign.append((f, f"post-{post:02d}.png", "back cover/end"))
                continue
            n = p - offs[p]
            if n < 1:
                if first_segment:
                    pre += 1
                    assign.append((f, f"pre-{pre:02d}.png", "front matter"))
                else:
                    assign.append((f, None, f"pdf {p}: before page 1 in segment {k}"))
                continue
            if (lo and n < lo) or (hi and n > hi):
                assign.append((f, None, f"pdf {p} = p. {n}: outside the range used from this PDF"))
                continue
            if n in used:
                assign.append((f, None, f"pdf {p} = p. {n}: duplicate"))
                continue
            used.add(n)
            assign.append((f, f"{n:04d}.png", f"pdf {p}"))
    missing = [n for n in range(1, max(used) + 1) if n not in used] if used else []
    return assign, missing, notes


def name(folder):
    base = os.path.join(HERE, folder)
    assign, missing, notes = plan(folder)
    disc = os.path.join(base, "_discarded")
    record = {"folder": folder, "pages": {}, "discarded": {}, "missing_numbers": missing,
              "gaps_between_segments": notes}
    for f, dest, reason in assign:
        source = os.path.basename(f)
        if dest:
            os.rename(f, os.path.join(base, dest))
            record["pages"][dest] = source
        else:
            os.makedirs(disc, exist_ok=True)
            os.rename(f, os.path.join(disc, source))
            record["discarded"][source] = reason
    pathlib.Path(base, "_pages.json").write_text(json.dumps(record, ensure_ascii=False, indent=1), encoding="utf-8")
    raw = os.path.join(base, "_raw")
    if os.path.isdir(raw) and not os.listdir(raw):
        os.rmdir(raw)
    n_num = sum(1 for d in record["pages"] if d[0].isdigit())
    print(f"{folder}: {n_num} numbered pages, "
          f"{sum(1 for d in record['pages'] if d.startswith('pre'))} pre, "
          f"{sum(1 for d in record['pages'] if d.startswith('post'))} post, "
          f"{len(record['discarded'])} discarded, missing: {missing}")
    import fix_pages
    fix_pages.apply(folder)   # manual fixes from the manifest (duplicated or swapped leaves)


if __name__ == "__main__":
    cmd = sys.argv[1]
    folders = sys.argv[2:] or [t["folder"] for t in MAN["volumes"]]
    if cmd == "read":
        for c in folders:
            read(c)
    elif cmd == "plan":
        for c in folders:
            assign, missing, _ = plan(c)
            d = sum(1 for _, x, _ in assign if x is None)
            print(f"{c}: {len(assign) - d} named, {d} discarded, missing: {missing}")
    elif cmd == "name":
        for c in folders:
            name(c)
