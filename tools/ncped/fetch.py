"""Copy the New Concise Pali-English Dictionary (NCPED) that the grammar card shows below DPD's meaning.

The NCPED was compiled by SuttaCentral from Buddhadatta's Concise Pali-English Dictionary,
updated and corrected from Margaret Cone's Dictionary of Pali; J.R. Bhaddacak converted ṁ to ṃ,
split it by the first two letters of the entry and edited it. His copy, licensed CC BY-SA 4.0
like this repository, is at github.com/bhaddacak/bhaddacak.github.io/tree/main/assets/ncped. It
is copied as it is, from a fixed commit, into ncped/<first two letters>.json (one array of
{entry, grammar, definition, xr} per file), plus ncped/source.json saying where it came
from. scripts/ncped.js reads it.

Usage:
  python3 tools/ncped/fetch.py [COMMIT]
COMMIT defaults to the one below; give another to update the copy.
"""
import json, os, sys, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "ncped")
REPO = "bhaddacak/bhaddacak.github.io"
COMMIT = "9cb8e927d0fe98c7d4fa80c3746505402fcac931"   # main on 2026-10-30


def get(url):
    with urllib.request.urlopen(url, timeout=60) as resp:
        return resp.read()


def main(commit):
    listing = json.loads(get(f"https://api.github.com/repos/{REPO}/contents/assets/ncped?ref={commit}"))
    names = sorted(f["name"] for f in listing if f["name"].endswith(".json"))
    os.makedirs(OUT, exist_ok=True)
    entries = 0
    for name in names:
        data = get(f"https://raw.githubusercontent.com/{REPO}/{commit}/assets/ncped/{urllib.parse.quote(name)}")
        entries += len(json.loads(data))   # it must be valid JSON
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(data)
    source = {
        "title": "New Concise Pali-English Dictionary",
        "compiled_by": "SuttaCentral, from A. P. Buddhadatta's Concise Pali-English Dictionary, "
                       "updated and corrected from Margaret Cone's Dictionary of Pali",
        "edited_by": "J.R. Bhaddacak",
        "licence": "CC BY-SA 4.0",
        "source": f"https://github.com/{REPO}/tree/{commit}/assets/ncped",
        "files": names,
    }
    with open(os.path.join(OUT, "source.json"), "w", encoding="utf-8") as f:
        json.dump(source, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{len(names)} files, {entries} entries → {os.path.normpath(OUT)}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else COMMIT)
