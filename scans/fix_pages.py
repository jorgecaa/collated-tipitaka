"""Apply the manual page fixes of the manifest to named scan folders.

The naming in extract.py assumes the PDF pages follow the book order. A few PDFs break that
assumption: the same leaf scanned twice (the copy then takes the number of the next page,
which is missing), two leaves swapped, or a stretch of unnumbered index pages split wrongly.
Those cases were found by checking every named page (printed number, side of the number,
and similarity with the previous page) and confirmed by eye; they are listed in the
manifest under "page_fixes":

  "page_fixes": {
    "discard": {"0530": "duplicate of 0529 (page 530 not scanned)"},
    "rename":  {"0398": "0399", "0399": "0398"}
  }

discard: the file goes to _discarded/ (under its source name) and its number becomes missing.
rename:  files are renamed (all at once, so swaps work).
_pages.json and _zones.json are updated. Applying the fixes twice is a no-op: _pages.json
records "fixes_applied".

Usage: python3 fix_pages.py [folder…]   (no folders = all with fixes); then run vri_index.py
"""
import json, os, pathlib, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MAN = json.load(open(os.path.join(HERE, "manifest.json")))


def apply(folder):
    fixes = next(t for t in MAN["volumes"] if t["folder"] == folder).get("page_fixes")
    if not fixes:
        return
    base = os.path.join(HERE, folder)
    pages_path, zones_path = os.path.join(base, "_pages.json"), os.path.join(base, "_zones.json")
    record = json.load(open(pages_path))
    if record.get("fixes_applied"):
        print(f"{folder}: fixes already applied")
        return
    zones = json.load(open(zones_path)) if os.path.exists(zones_path) else {}

    for name, reason in fixes.get("discard", {}).items():
        source = record["pages"].pop(f"{name}.png")
        os.makedirs(os.path.join(base, "_discarded"), exist_ok=True)
        os.rename(os.path.join(base, f"{name}.png"), os.path.join(base, "_discarded", source))
        record["discarded"][source] = reason
        zones.pop(name, None)

    renames = fixes.get("rename", {})
    for old in renames:            # two steps, so that swaps do not collide
        os.rename(os.path.join(base, f"{old}.png"), os.path.join(base, f"{old}.png.tmp"))
    sources = {old: record["pages"].pop(f"{old}.png") for old in renames}
    old_zones = {old: zones.pop(old, None) for old in renames}
    for old, new in renames.items():
        os.rename(os.path.join(base, f"{old}.png.tmp"), os.path.join(base, f"{new}.png"))
        record["pages"][f"{new}.png"] = sources[old]
        if old_zones[old]:
            zones[new] = old_zones[old]

    numbered = {int(k[:4]) for k in record["pages"] if k[:4].isdigit()}
    record["missing_numbers"] = [n for n in range(1, max(numbered) + 1) if n not in numbered]
    record["pages"] = dict(sorted(record["pages"].items()))
    record["fixes_applied"] = fixes
    pathlib.Path(pages_path).write_text(json.dumps(record, ensure_ascii=False, indent=1), encoding="utf-8")
    if zones:
        pathlib.Path(zones_path).write_text(json.dumps(dict(sorted(zones.items()))), encoding="utf-8")
    print(f"{folder}: fixes applied, missing: {record['missing_numbers']}")


if __name__ == "__main__":
    folders = sys.argv[1:] or [t["folder"] for t in MAN["volumes"] if t.get("page_fixes")]
    for c in folders:
        apply(c)
