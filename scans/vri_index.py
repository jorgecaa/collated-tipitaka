"""Generate scans/vri_index.json: from every root (mūla) VRI text file to its scanned volume.

Contents:
  files:   {id: {"volumes": {"<M volume>": folder}, "marks": [page of every <pb M>, in order]}}
            "<M volume>" is the number before the dot in the mark ("" when there is none).
  errata:  {id: {position: corrected page}}  VRI marks that break the sequence and can be
            corrected unambiguously (the previous and the next mark fix the value), plus
            verified manual entries in MANUAL_ERRATA.
  folders: {folder: {"missing": [...], "lastPage": n}}  numbers with no image in the scan and
            the last numbered page of the volume.

Also writes scans/vri_errata.json (the errata only), which the reader loads to show the
right Myanmar page number in the page dividers.

Usage: python3 vri_index.py   (reads public/json/full-tree.json and public/text/)
"""
import json, os, pathlib, re

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, "..", "public")

# VRI file prefix → {volume number in the M mark: scan folder}
VOLUMES = {
    "1a": {"": "01-vin-parajika"}, "1b": {"": "02-vin-pacittiya"}, "1c": {"": "03-vin-mahavagga"},
    "1d": {"": "04-vin-culavagga"}, "1e": {"": "05-vin-parivara"},
    **{p: {"1": "06-dn1-silakkhandhavagga", "2": "07-dn2-mahavagga", "3": "08-dn3-pathikavagga"}
       for p in ("aa", "ab", "ac")},
    **{p: {"1": "09-mn1-mulapannasa", "2": "10-mn2-majjhimapannasa", "3": "11-mn3-uparipannasa"}
       for p in ("ba", "bb", "bc")},
    **{p: {"1": "12-sn1-sagatha-nidana", "2": "13-sn2-khandha-salayatana", "3": "14-sn3-mahavagga"}
       for p in ("ca", "cb", "cc", "cd", "ce")},
    **{p: {"1": "15-an1-nipata-01-04", "2": "16-an2-nipata-05-07", "3": "17-an3-nipata-08-11"}
       for p in ("da", "db", "dc", "dd", "de", "df", "dg", "dh", "di", "dj", "dk")},
    **{p: {"": "18-kn01-khp-dhp-ud-iti-snp"} for p in ("ea", "eb", "ec", "ed", "ee")},
    **{p: {"": "19-kn02-vv-pv-thag-thig"} for p in ("ef", "eg", "eh", "ei")},
    "ej": {"1": "20-kn03-apadana-1", "2": "21-kn04-apadana-2-bv-cp"},
    "ek": {"2": "21-kn04-apadana-2-bv-cp"}, "el": {"2": "21-kn04-apadana-2-bv-cp"},
    "em": {"1": "22-kn05-jataka-1", "2": "23-kn06-jataka-2"},
    "en": {"": "24-kn07-mahaniddesa"}, "eo": {"": "25-kn08-culaniddesa"},
    "ep": {"": "26-kn09-patisambhidamagga"},
    "eq": {"": "27-kn10-netti-petakopadesa"}, "es": {"": "27-kn10-netti-petakopadesa"},
    "er": {"": "28-kn11-milindapanha"},
    "2a": {"": "29-abh01-dhammasangani"}, "2b": {"": "30-abh02-vibhanga"},
    "2c": {"": "31-abh03-dhatukatha-puggalapannatti"}, "2d": {"": "31-abh03-dhatukatha-puggalapannatti"},
    "2e": {"": "32-abh04-kathavatthu"},
    "2f": {"1": "33-abh05-yamaka-1", "2": "34-abh06-yamaka-2", "3": "35-abh07-yamaka-3"},
    "2g": {"1": "36-abh08-patthana-1", "2": "37-abh09-patthana-2", "3": "38-abh10-patthana-3",
           "4": "39-abh11-patthana-4", "5": "40-abh12-patthana-5"},
}


def root_files():
    tree = json.load(open(os.path.join(PUB, "json", "full-tree.json")))
    def mula_files(n):
        out = [n["fm"]] if "fm" in n else []
        for c in n.get("c", []):
            out += mula_files(c)
        return out
    return [f for p in tree[:3] for f in mula_files(p)]


def errata(marks):
    """Positions whose page does not fit between a previous and a next consecutive mark
    (e.g. .99, .10, .101 → .100). Only corrected when the neighbours fix the value."""
    out = {}
    for i in range(1, len(marks) - 1):
        (va, a), (v, n), (vb, b) = marks[i - 1], marks[i], marks[i + 1]
        if va == v == vb and b == a + 2 and n != a + 1:
            out[i] = a + 1
    # first mark of the file followed by a consecutive one that does not fit (eh1: .19, .220)
    if len(marks) >= 2:
        (v, n), (vb, b) = marks[0], marks[1]
        if v == vb and n != b - 1 and str(b - 1).endswith(str(n)):
            out[0] = b - 1
    return out


# Verified VRI mark errors that sequence checks alone cannot catch:
# file → {0-based mark position: corrected page}.
MANUAL_ERRATA = {}


def main():
    idx = {"files": {}, "errata": {}, "folders": {}}
    for f in root_files():
        volumes = VOLUMES.get(f[:2])
        if volumes is None:
            raise SystemExit(f"no volume for {f}")
        text = open(os.path.join(PUB, "text", f"{f}.txt")).read()
        marks = [(m.group(1), int(m.group(2))) for m in re.finditer(r"<pb M=(\d*)\.(\d+)/>", text)]
        unknown = [v for v, _ in marks if v not in volumes]
        if unknown:
            raise SystemExit(f"{f}: volume mark {set(unknown)} not expected in {volumes}")
        idx["files"][f] = {"volumes": volumes, "marks": [f"{v}.{n}" for v, n in marks]}
        e = errata(marks)
        for i, n in MANUAL_ERRATA.get(f, {}).items():
            if not (0 <= i < len(marks)):
                raise SystemExit(f"{f}: manual erratum position {i} out of range (0..{len(marks) - 1})")
            e[i] = n
        if e:
            idx["errata"][f] = {str(i): n for i, n in sorted(e.items())}
    unknown_errata = set(MANUAL_ERRATA) - set(idx["files"])
    if unknown_errata:
        raise SystemExit(f"manual errata for unknown files: {sorted(unknown_errata)}")
    for c in sorted({c for t in VOLUMES.values() for c in t.values()}):
        rec = json.load(open(os.path.join(HERE, c, "_pages.json")))
        numbered = [int(k[:4]) for k in rec["pages"] if k[:4].isdigit()]
        idx["folders"][c] = {"missing": rec["missing_numbers"], "lastPage": max(numbered)}
    pathlib.Path(HERE, "vri_index.json").write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")
    # the errata alone, small, for the reader (page dividers next to the M marks)
    pathlib.Path(HERE, "vri_errata.json").write_text(json.dumps(idx["errata"]), encoding="utf-8")
    print(len(idx["files"]), "files; errata:", idx["errata"])


if __name__ == "__main__":
    main()
