"""Build the Monier-Williams Sanskrit-English Dictionary that the dictionary panel shows in its MW tab.

The source is the GoldenDict (StarDict) export of the Digital Pāḷi Dictionary project,
mw-gd.zip from github.com/digitalpalidictionary/other-dictionaries/releases (latest:
https://github.com/digitalpalidictionary/other-dictionaries/releases/latest/download/mw-gd.zip),
itself built from the raw data of the Cologne Digital Sanskrit Dictionaries
(github.com/sanskrit-lexicon/csl-orig, v02/mw). It is M. Monier-Williams, A Sanskrit-English
Dictionary (1899), with one entry per headword in IAST and its homonyms inside.

The digital edition is "Copyright © 2014 The Sanskrit Library and Thomas Malten" under CC BY-NC-SA
3.0 (the header of v02/mw), unlike this repository (CC BY-SA): the database is not committed
(.gitignore), it is built and copied to each install, like the extraction of DPD behind the
grammar card. Only for non-commercial use.

It writes server-data/db/mw.db, read by server/mw:
  words    every key the panel may look up (the headwords and their spellings in IAST from the
           synonym file; the SLP1 ones are left out) → its headword
  entries  headword → its HTML, zlib-compressed
  info     source, licence, when it was built
The HTML loses the page around it (doctype, head, body), the record numbers ([ID=…]) and the
leftovers of the source markup: <listinfo/> is dropped, a correction (<chg>) keeps only its new
text (none when it deletes), and <is>, <arab> and the misspelt <neṭ> keep their text. The links to the scanned page of
the printed book stay.

Usage:
  python3 tools/mw/build.py PATH/TO/mw-gd.zip [OUT]
OUT defaults to server-data/db/mw.db.
"""
import argparse, datetime, gzip, io, os, re, sqlite3, struct, sys, zipfile, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "..", "..", "server-data", "db", "mw.db")

# a key in SLP1 (A for ā, f for ṛ, z for ṣ…), not in IAST
SLP1 = re.compile(r"[A-Zfqwxz]")

PAGE = re.compile(r"^.*?<body>|</body>\s*</html>\s*$", re.S)
RECORD_ID = re.compile(r'\s*<span class="record-id">\[ID=[^\]]*\]</span>')
LISTINFO = re.compile(r"<listinfo[^>]*/>")
CHANGE = re.compile(r"<chg\b[^>]*>(?:<old>.*?</old>)?\s*(?:<ne[wṭ]>(.*?)</ne[wṭ]>)?</chg>", re.S)
UNWRAP = re.compile(r"</?(?:is|arab|neṭ)\b[^>]*>")


def read(zip_path):
    """The StarDict files in the zip → [(key, html)] in the order of the index, {synonym: index}."""
    with zipfile.ZipFile(zip_path) as z:
        name = lambda end: next(n for n in z.namelist() if n.endswith(end))
        idx = z.read(name(".idx"))
        data = gzip.GzipFile(fileobj=io.BytesIO(z.read(name(".dict.dz")))).read()
        syn = gzip.GzipFile(fileobj=io.BytesIO(z.read(name(".syn.dz")))).read()
    entries, i = [], 0
    while i < len(idx):
        j = idx.index(b"\0", i)
        offset, size = struct.unpack(">II", idx[j + 1:j + 9])
        entries.append((idx[i:j].decode(), data[offset:offset + size].decode()))
        i = j + 9
    synonyms, i = {}, 0
    while i < len(syn):
        j = syn.index(b"\0", i)
        synonyms[syn[i:j].decode()] = struct.unpack(">I", syn[j + 1:j + 5])[0]
        i = j + 5
    return entries, synonyms


def clean(html):
    html = PAGE.sub("", html)
    html = RECORD_ID.sub("", html)
    html = LISTINFO.sub("", html)
    html = CHANGE.sub(lambda m: m.group(1) or "", html)
    return UNWRAP.sub("", html).strip()


def build(zip_path, out):
    """zip_path: mw-gd.zip, a file that exists; out: mw.db, in a directory that exists."""
    if not os.path.isfile(zip_path):
        sys.exit(f"{zip_path}: not a file")
    if not os.path.isdir(os.path.dirname(out)):
        sys.exit(f"{out}: no such directory")
    entries, synonyms = read(zip_path)
    tmp = out + ".tmp"
    if os.path.exists(tmp):
        os.remove(tmp)
    dst = sqlite3.connect(tmp)
    dst.execute("CREATE TABLE entries (headword TEXT PRIMARY KEY, html BLOB NOT NULL) WITHOUT ROWID")
    dst.execute("CREATE TABLE words (word TEXT PRIMARY KEY, headword TEXT NOT NULL) WITHOUT ROWID")
    html = {}
    for key, text in entries:   # a key that comes twice: both entries, one after the other
        html[key] = html[key] + "\n" + clean(text) if key in html else clean(text)
    dst.executemany("INSERT INTO entries VALUES (?, ?)",
                    ((key, zlib.compress(text.encode(), 9)) for key, text in html.items()))
    words = {key: key for key in html}
    for word, i in synonyms.items():
        if not SLP1.search(word) and word not in words:
            words[word] = entries[i][0]
    dst.executemany("INSERT INTO words VALUES (?, ?)", words.items())
    dst.execute("CREATE TABLE info (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    dst.executemany("INSERT INTO info VALUES (?, ?)", [
        ("source", "Monier-Williams, A Sanskrit-English Dictionary (1899); Cologne Digital Sanskrit Dictionaries, "
                   "https://www.sanskrit-lexicon.uni-koeln.de; export of github.com/digitalpalidictionary/other-dictionaries"),
        ("license", "Copyright © 2014 The Sanskrit Library and Thomas Malten; CC BY-NC-SA 3.0, "
                    "https://creativecommons.org/licenses/by-nc-sa/3.0/"),
        ("built", datetime.date.today().isoformat()),
    ])
    dst.commit()
    dst.execute("VACUUM")
    dst.close()
    os.replace(tmp, out)
    print(f"{out}: {len(html)} entries, {len(words)} words, {os.path.getsize(out) / 1e6:.1f} MB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("zip", help="mw-gd.zip, the StarDict export of the dictionary")
    parser.add_argument("out", nargs="?", default=DEFAULT_OUT, help="where mw.db is written (default: server-data/db/mw.db)")
    args = parser.parse_args()
    build(args.zip, os.path.abspath(args.out))
