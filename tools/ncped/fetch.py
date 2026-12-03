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
import argparse, ipaddress, json, os, pathlib, socket, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "ncped")
REPO = "bhaddacak/bhaddacak.github.io"
COMMIT = "9cb8e927d0fe98c7d4fa80c3746505402fcac931"   # main on 2026-10-30
HOSTS = {"api.github.com", "raw.githubusercontent.com"}   # the only hosts the copy is downloaded from


def get(url):
    """The body at url: only from HOSTS, over http or https, and from a public address."""
    parts = urllib.parse.urlsplit(url)
    host = parts.hostname or ""
    if parts.scheme not in ("http", "https") or host not in HOSTS:
        raise ValueError(f"not a host of the copy: {url}")
    for info in socket.getaddrinfo(host, parts.port or 443):
        if not ipaddress.ip_address(info[4][0]).is_global:   # loopback, private and reserved addresses are refused
            raise ValueError(f"{host} is not at a public address: {info[4][0]}")
    with urllib.request.urlopen(url, timeout=60) as resp:
        return resp.read()


def main(commit):
    listing = json.loads(get(f"https://api.github.com/repos/{REPO}/contents/assets/ncped?ref={commit}"))
    names = sorted(f["name"] for f in listing if f["name"].endswith(".json"))
    for name in names:   # the listing is downloaded data: only plain names, files of ncped/
        if os.path.basename(name) != name or name.startswith("."):
            raise ValueError(f"unexpected file in the listing: {name}")
    os.makedirs(OUT, exist_ok=True)
    entries = 0
    for name in names:
        data = get(f"https://raw.githubusercontent.com/{REPO}/{commit}/assets/ncped/{urllib.parse.quote(name)}")
        entries += len(json.loads(data))   # it must be valid JSON
        pathlib.Path(OUT, name).write_bytes(data)
    source = {
        "title": "New Concise Pali-English Dictionary",
        "compiled_by": "SuttaCentral, from A. P. Buddhadatta's Concise Pali-English Dictionary, "
                       "updated and corrected from Margaret Cone's Dictionary of Pali",
        "edited_by": "J.R. Bhaddacak",
        "licence": "CC BY-SA 4.0",
        "source": f"https://github.com/{REPO}/tree/{commit}/assets/ncped",
        "files": names,
    }
    pathlib.Path(OUT, "source.json").write_text(json.dumps(source, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(names)} files, {entries} entries → {os.path.normpath(OUT)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("commit", nargs="?", default=COMMIT, help="another commit updates the copy")
    main(parser.parse_args().commit)
