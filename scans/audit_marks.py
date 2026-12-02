"""Audit <pb M=...> marks in root (mūla) texts for likely dropped or misnumbered marks.

Report-only: lists sequence anomalies (skipped, repeated, or decreasing page numbers within a
volume) and unusually long stretches between consecutive M marks (> ratio × the file's median
word count). Each hit must be checked against the scanned pages before adding an entry to
MANUAL_ERRATA in scans/vri_index.py.

Usage: python3 scans/audit_marks.py [--ratio 1.7]
"""
import argparse, os, re, statistics
from vri_index import MANUAL_ERRATA, PUB, errata, root_files

MARK_RE = re.compile(r"<pb M=(\d*)\.(\d+)/>")
NOTE_RE = re.compile(r"<n>.*?</n>", re.DOTALL)
TAG_RE = re.compile(r"<[^>]+>")
LINE_PREFIX_RE = re.compile(r"(?m)^[a-z]+:(?:\d+:)?")


def word_count(fragment):
    clean = LINE_PREFIX_RE.sub(" ", fragment)
    clean = NOTE_RE.sub(" ", clean)
    clean = TAG_RE.sub(" ", clean)
    return len(clean.split())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ratio", type=float, default=1.7,
                        help="flag stretches longer than RATIO × file median words (default: 1.7)")
    args = parser.parse_args()

    anomalies = []
    stretches = []
    all_counts = []
    per_file = []

    for f in root_files():
        text = open(os.path.join(PUB, "text", f"{f}.txt")).read()
        matches = list(MARK_RE.finditer(text))
        marks = [(m.group(1), int(m.group(2))) for m in matches]
        auto_e = errata(marks)
        manual_e = MANUAL_ERRATA.get(f, {})
        covered = set(auto_e) | set(manual_e)

        # Sequence anomalies within the same volume
        for i in range(1, len(marks)):
            (va, a), (vb, b) = marks[i - 1], marks[i]
            if va != vb:
                continue
            if b == a + 1:
                continue
            kind = "repeat" if b == a else ("skip" if b > a + 1 else "backward")
            note = []
            if (i - 1) in auto_e:
                note.append(f"auto[{i - 1}]->{auto_e[i - 1]}")
            if i in auto_e:
                note.append(f"auto[{i}]->{auto_e[i]}")
            if (i - 1) in manual_e:
                note.append(f"manual[{i - 1}]->{manual_e[i - 1]}")
            if i in manual_e:
                note.append(f"manual[{i}]->{manual_e[i]}")
            anomalies.append((f, kind, i - 1, f"{va}.{a}", i, f"{vb}.{b}", ", ".join(note)))

        counts = [
            word_count(text[matches[i - 1].end():matches[i].start()])
            for i in range(1, len(matches))
        ]
        all_counts.extend(counts)
        per_file.append((f, marks, counts, covered))

    global_median = statistics.median(all_counts) if all_counts else 0

    for f, marks, counts, covered in per_file:
        if not counts:
            continue
        med = statistics.median(counts) if len(counts) >= 3 else global_median
        if med <= 0:
            continue
        for i, words in enumerate(counts, start=1):
            ratio = words / med
            if ratio > args.ratio:
                (va, a), (vb, b) = marks[i - 1], marks[i]
                flags = []
                if va == vb and b != a + 1:
                    flags.append(f"jump:{a}->{b}")
                if (i - 1) in covered or i in covered:
                    flags.append("near-erratum")
                stretches.append((ratio, f, i - 1, f"{va}.{a}", i, f"{vb}.{b}", words, med, ", ".join(flags)))

    print(f"=== Sequence anomalies ({len(anomalies)}) ===")
    for f, kind, i0, m0, i1, m1, note in anomalies:
        suffix = f"  [{note}]" if note else ""
        print(f"  {f:6s} {kind:8s} marks[{i0}]={m0} -> marks[{i1}]={m1}{suffix}")

    stretches.sort(key=lambda r: (-r[0], r[1], r[2]))
    print(f"\n=== Long stretches > {args.ratio:.1f}x file median ({len(stretches)}) ===")
    for ratio, f, i0, m0, i1, m1, words, med, flags in stretches:
        suffix = f"  [{flags}]" if flags else ""
        print(f"  {ratio:5.2f}x  {f:6s} marks[{i0}]={m0} -> marks[{i1}]={m1}  ({words}w vs median {med:.0f}w){suffix}")


if __name__ == "__main__":
    main()
