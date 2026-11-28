"""Classify the offset changes of each volume from scans/<folder>/_reading.json.

- noise:  a segment with ≤ 2 supports and the same offset on both sides → ignored
- blank:  exactly one number is missing, even, after an odd page (a blank verso that was
          not scanned, before a section that starts on an odd page) → no text is lost
- review: any other case (≥ 2 numbers missing, extra pages, restart…)

Usage: python3 transitions.py [folder…]
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def clean(segs):
    segs = [dict(s) for s in segs]
    changed = True
    while changed:
        changed = False
        for i in range(1, len(segs) - 1):
            a, s, b = segs[i - 1], segs[i], segs[i + 1]
            if s["support"] <= 2 and a["offset"] == b["offset"]:
                a["to"], a["support"] = b["to"], a["support"] + b["support"]
                del segs[i:i + 2]
                changed = True
                break
    return segs


def transitions(segs):
    out = []
    for a, b in zip(segs, segs[1:]):
        last_a = a["to"] - a["offset"]            # last confirmed number of A
        first_b = b["from"] - b["offset"]         # first confirmed number of B
        between_pdf = b["from"] - a["to"] - 1     # PDF pages between them
        between_num = first_b - last_a - 1        # printed numbers between them
        missing = between_num - between_pdf
        kind = "review"
        if missing == 1 and a["offset"] - b["offset"] == 1 and between_pdf <= 2:
            # the missing number is the one after the last page of A if that page is odd
            if last_a % 2 == 1:
                kind = "blank"
        out.append({"a": a, "b": b, "last_a": last_a, "first_b": first_b, "between_pdf": between_pdf,
                    "missing": missing, "kind": kind})
    return out


if __name__ == "__main__":
    man = json.load(open(os.path.join(HERE, "manifest.json")))
    folders = sys.argv[1:] or [t["folder"] for t in man["volumes"]]
    total = {}
    for c in folders:
        rep = json.load(open(os.path.join(HERE, c, "_reading.json")))
        for k, seg in enumerate(rep["pdf_segments"]):
            for t in transitions(clean(seg["segments"])):
                total[t["kind"]] = total.get(t["kind"], 0) + 1
                if t["kind"] != "blank":
                    print(f"{c} t{k}: pdf {t['a']['to']}(={t['last_a']}) → pdf {t['b']['from']}(={t['first_b']}) "
                          f"offset {t['a']['offset']}→{t['b']['offset']} between_pdf={t['between_pdf']} "
                          f"missing={t['missing']}  [{t['kind']}]")
    print(total)
