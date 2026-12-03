"""Copy the Pali Text Society's Pali-English Dictionary (PED) that the dictionary panel shows in its PED tab.

The source is J.R. Bhaddacak's copy, github.com/bhaddacak/bhaddacak.github.io/tree/main/assets/ptsped:
the PED of T.W. Rhys Davids and W. Stede, revised in accordance with the 2015 "Reprint with
corrections" by K.R. Norman, William Pruitt and Peter Jackson, in the digital version released by
Buddhadust (proofread 2021). It comes as one gzipped JSON file per initial letter, an array of
{t: headword, d: definition as HTML}.

It is copied from a fixed commit into public/ped/, uncompressed (the server compresses what it
sends): the entries, in the order of the source files, cut into files of about 48 kB
(entries-<n>.json, an array of {t, d}; the entries of a headword stay in one file), so that a
lookup downloads about 16 kB compressed; public/ped/index.json, the headwords of each of those
files ([[headword, …], …], about 47 kB compressed), which the reader downloads once to know
whether the PED has a word and which file to ask for; and public/ped/source.json saying where it
came from. The HTML is
reduced to the elements of the text (p, b, i, br, sup, sub, hr, span, div, h4), with only the
classes that scripts/ped.js styles: in1 (the block of compounds of an entry) and f2 / g (the
page numbers of the printed edition); links are dropped, their text kept.

The PED does not mark its definitions: the English meaning stands among the grammar, the
etymology, the references and the forms. It is found here and marked <span class="def">, so that
the panel can set it apart (see mark_definitions): after the headword of an entry, its grammar
(in round brackets) and its etymology (in square ones); after the number of each sense; and after
each compound of the block of compounds. It runs until the first reference to a text (D II 96),
a cross-reference (cf., see, =), a colon, a dash, or a new sentence, unless the sentences after it
go on explaining the word in English prose (see prose). What starts with a
grammatical term (preterit, past participle…) or with a stem (gacch°) is a list of forms, not a
definition, and a stem after it ends it (in °vākya).

Usage:
  python3 tools/ped/fetch.py [COMMIT]
COMMIT defaults to the one below; give another to update the copy.
  python3 tools/ped/fetch.py --relayout
writes the files again from the copy already in public/ped/ (for a change of their layout),
without downloading it.
"""
import argparse, gzip, html, ipaddress, json, os, pathlib, re, socket, urllib.parse, urllib.request
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "ped")
REPO = "bhaddacak/bhaddacak.github.io"
COMMIT = "9cb8e927d0fe98c7d4fa80c3746505402fcac931"   # main on 2026-10-30
HOSTS = {"api.github.com", "raw.githubusercontent.com"}   # the only hosts the copy is downloaded from

# the texts the PED refers to: a definition ends where a reference to them begins
TEXTS = ("Ja A S D Vin Pv-a Snp Dhp-a Miln M Vism Pj Vv-a Sv Dhp Pv It Pp Thag As Nidd Saddh Vv Dhs Mhv "
         "Vibh-a Thig-a Vibh Thig Nett Divy JPTS Ud Mvu Kv BMPE Pp-a Abhidh-av Bv Cp Tikap Sp Mhbv Jm Abh Khp "
         "Ap Lal Sn Spk Ps J Mp Kacc Mil Cpd Th-a Ud-a It-a Snp-a Ap-a Bv-a Cp-a Vin-a Kv-a Paṭis Nd Thag-a").split()
REFERENCE = re.compile(r"(?<![\w\-])(?:(?:" + "|".join(re.escape(t) for t in sorted(TEXTS, key=len, reverse=True)) +
                       r")(?= (?:[IVX]+\b|\d)| ?\(|[;,.]|$)"
                       # or any other: a capitalised abbreviation with a volume or a page
                       r"|[A-Z][\w\-]{0,9}\.? (?:[IVX]+ )?\d)")
# what ends a definition besides a reference
END = re.compile(r"\. (?=[A-Z(\[—\"])|:|\s—|\(—|\(=|[;,]? (?:=|(?:cf|esp|e\.g|viz|i\.e|q\.v|v\.l)\.|(?:see|also|usually|"
                 r"mostly|often|only|in phrase|in compounds?)\b)"
                 # the forms that follow it: feminine °ikā, in °vākya, (°ñāṇa)
                 r"|[;,]?\s(?:(?:feminine|masculine|neuter|plural|in|as)\s)?\(?[^\s(]*°")
# a list of forms, not a definition
GRAMMAR = re.compile(r"(?:\d\w* )?(?:singular |plural )?(?:preterit|aorist|past participle|present participle|"
                     r"gerund|gerundive|infinitive|causative|passive|denominative|optative|imperative|future|"
                     r"conditional|absolutive|feminine|masculine|neuter|adverb|instrumental|accusative|genitive|"
                     r"dative|locative|ablative|nominative|vocative|plural|singular|3rd|1st|2nd|derivative)\b")
SENSE = re.compile(r"(?:^|\n|— )\d+\. |(?:^|\n|— |[.;)] ?)\((?:[a-z]|\d+)\) ")   # 1. … or (a) …


SENTENCE_END = re.compile(r"\. (?=[A-Z(\[—\"])")


def prose(sentence):
    """Whether a sentence explains the word in English: not a list of references, forms or Pāli."""
    words = re.findall(r"[^\s;,:()\[\]=]+", sentence)
    if (len(words) < 2 or re.match(r"(?:Cf\.|See |At |In |As |Also |Only |—|\(|\d)", sentence) or REFERENCE.match(sentence)
            or re.match(r"[A-Z][\w\-]{0,9}\.? (?:§|[IVX]+\b|\d)", sentence)    # a reference
            or GRAMMAR.match(sentence.lower()) or "—" in sentence             # forms; what follows a dash
            or re.search(r"(?::|\b(?:cf|e\.g|viz|i\.e|q\.v)\.?)\s*$", sentence)   # it introduces a list
            or sentence.count("(") != sentence.count(")") or sentence.count("[") != sentence.count("]")
            or re.search(r'"[^"\s]*[āīūṃṅñṭḍṇḷ]', sentence)):        # it quotes the Pāli
        return False
    pali = sum(1 for w in words if re.search(r"[āīūṃṅñṭḍṇḷ°]", w))
    references = len(REFERENCE.findall(sentence))
    return pali < 0.15 * len(words) and references <= 0.2 * len(words)


def definition(text, pos):
    """The span (start, end) of the definition that may begin at pos in text, or None."""
    while True:   # the grammar and the etymology before it
        m = re.match(r"[\s.—–-]*(?:(?:and|or) \w+ ?)?", text[pos:])
        pos += m.end()
        if pos < len(text) and text[pos] in "([":
            opening, closing, depth, i = text[pos], ")]"["([".index(text[pos])], 0, pos
            while i < len(text):
                depth += (text[i] == opening) - (text[i] == closing)
                if depth == 0:
                    break
                i += 1
            pos = i + 1
            continue
        break
    rest = text[pos:]
    if (not rest or GRAMMAR.match(rest) or re.match(r"[^\s,]*°", rest)
            or rest.startswith(("see ", "cf.", "q.v.", "=", "in ", "as ", "only ", "Further "))):
        return None
    ends = [m.start() for m in (REFERENCE.search(rest), END.search(rest), SENSE.search(rest)) if m]
    end = min(ends) if ends else len(rest)
    if rest[:end].count("(") > rest[:end].count(")"):   # a bracket left open: up to it
        end = rest[:end].rfind("(")
    # ended with its sentence: the sentences after it in the paragraph that go on explaining the
    # word in English prose belong to it, references and all (Bhagavant: "… Usual translation
    # Blessed One, Exalted One.")
    while SENTENCE_END.match(rest, end):
        following = re.match(r"\. ([^\n]*?)(?=\. (?=[A-Z(\[—\"])|\.?\n|\.?$)", rest[end:])
        if not following or not prose(following.group(1)) or SENSE.search(following.group(0)):
            break
        end += 2 + len(following.group(1))
    meaning = rest[:end]
    meaning = meaning.rstrip(" ;,.\n")
    # not a definition: no word, or a sentence that introduces what follows ("… as follows", "… are")
    if not re.search(r"[a-z]{2}", meaning) or re.search(r"\bas follows$|\bfollowing$| (?:are|is|was|were)$|^(?:at|in|of|on|by|as)$", meaning):
        return None
    return pos, pos + len(meaning)


def mark_definitions(markup):
    """The markup with each definition in <span class="def">."""
    tokens = re.split(r"(<[^>]+>)", markup)
    out, i = [], 0
    first = True   # the next paragraph opens an entry (the first, or the one after <hr>)
    while i < len(tokens):
        tok = tokens[i]
        if not tok.startswith("<p"):
            out.append(tok)
            first = first or tok == "<hr>"
            i += 1
            continue
        j = tokens.index("</p>", i) if "</p>" in tokens[i:] else len(tokens)
        out.extend(mark_paragraph(tokens[i:j], compounds='class="in1"' in tok, entry=first))
        first = False
        i = j
    return "".join(out)


def mark_paragraph(tokens, compounds, entry):
    # the text of the paragraph, and where each text token is in it; where definitions may begin:
    # after the headword (its <b> and <sup>) or each compound's, and after the number of each sense
    text, where, starts = "", [], []
    for k, tok in enumerate(tokens):
        if tok in ("</b>", "</sup>"):
            if tok == "</b>" and k + 1 < len(tokens) and tokens[k + 1] == "<sup>":
                continue   # its number first
            heading = entry and not starts and not compounds
            compound = compounds and re.search(r"(?:^|\n)\s*[-°][^\n]*$", text)
            if heading or compound:
                starts.append(len(text))
        if tok.startswith("<"):
            text += "\n" if tok == "<br>" else ""
            continue
        plain = html.unescape(tok)
        where.append((k, len(text), plain))
        text += plain
    starts += [m.end() for m in SENSE.finditer(text)]
    spans = sorted(filter(None, (definition(text, s) for s in sorted(set(starts)))))
    # each text token cut at the edges of the spans
    out = list(tokens)
    for k, start, plain in where:
        pieces, pos = [], 0
        for a, b in spans:
            a, b = max(a - start, 0), min(b - start, len(plain))
            if a >= b or a < pos:
                continue
            pieces.append(html.escape(plain[pos:a], quote=False))
            pieces.append('<span class="def">' + html.escape(plain[a:b], quote=False) + "</span>")
            pos = b
        pieces.append(html.escape(plain[pos:], quote=False))
        out[k] = "".join(pieces)
    return out


TAGS = {"p", "b", "i", "br", "sup", "sub", "hr", "span", "div", "h4"}
VOID = {"br", "hr"}
CLASSES = {"in1", "f2", "g"}


class Cleaner(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []

    def handle_starttag(self, tag, attrs):
        if tag not in TAGS:
            return
        classes = [c for c in (dict(attrs).get("class") or "").split() if c in CLASSES]
        self.out.append(f'<{tag}{" class=" + chr(34) + " ".join(classes) + chr(34) if classes else ""}>')

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in TAGS and tag not in VOID:
            self.out.append(f"</{tag}>")

    def handle_data(self, data):
        self.out.append(html.escape(data, quote=False))


def clean(text):
    cleaner = Cleaner()
    cleaner.feed(text)
    cleaner.close()
    return "".join(cleaner.out)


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


CHUNK = 48 * 1024   # bytes of JSON in a file of entries


def write_copy(entries, commit):
    """Writes the files of public/ped/ for entries ([{t, d}] in the order of the source files)."""
    compact = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    chunks, current, size = [], [], 0
    for e in entries:
        n = len(compact(e).encode())
        if current and size + n > CHUNK and e["t"] != current[-1]["t"]:   # a headword's entries stay together
            chunks.append(current)
            current, size = [], 0
        current.append(e)
        size += n
    if current:
        chunks.append(current)
    os.makedirs(OUT, exist_ok=True)
    written = {"index.json", "source.json"}
    for n, chunk in enumerate(chunks):
        name = f"entries-{n}.json"
        pathlib.Path(OUT, name).write_text(compact(chunk), encoding="utf-8")
        written.add(name)
    pathlib.Path(OUT, "index.json").write_text(compact([list(dict.fromkeys(e["t"] for e in chunk)) for chunk in chunks]), encoding="utf-8")
    for name in os.listdir(OUT):   # the files of an earlier layout
        if name.endswith(".json") and name not in written:
            os.remove(os.path.join(OUT, name))
    source = {
        "title": "The Pali Text Society's Pali-English Dictionary",
        "authors": "T. W. Rhys Davids and William Stede",
        "revision": "revised in accordance with the 2015 Reprint with corrections by K. R. Norman, "
                    "William Pruitt and Peter Jackson",
        "digital_version": "Buddhadust (proofread 2021), formatted by J.R. Bhaddacak",
        "source": f"https://github.com/{REPO}/tree/{commit}/assets/ptsped",
        "chunks": len(chunks),
    }
    pathlib.Path(OUT, "source.json").write_text(json.dumps(source, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(entries)} entries in {len(chunks)} files → {os.path.normpath(OUT)}")


def main(commit):
    listing = json.loads(get(f"https://api.github.com/repos/{REPO}/contents/assets/ptsped?ref={commit}"))
    names = sorted(f["name"] for f in listing if f["name"].endswith(".gz"))
    entries = []
    for name in names:
        data = json.loads(gzip.decompress(get(
            f"https://raw.githubusercontent.com/{REPO}/{commit}/assets/ptsped/{urllib.parse.quote(name)}")))
        entries += [{"t": e["t"], "d": mark_definitions(clean(e["d"]))} for e in data]
    write_copy(entries, commit)


def relayout():
    """The copy in public/ped/ written again: from its files of entries, or from the earlier
    layout, one file per initial listed in source.json."""
    source = json.load(open(os.path.join(OUT, "source.json"), encoding="utf-8"))
    names = ([f"entries-{n}.json" for n in range(source["chunks"])] if "chunks" in source
             else [f"{initial}.json" for initial in source["files"]])
    entries = []
    for name in names:
        entries += json.load(open(os.path.join(OUT, name), encoding="utf-8"))
    write_copy(entries, re.search(r"/tree/([0-9a-f]+)/", source["source"]).group(1))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("commit", nargs="?", default=COMMIT, help="another commit updates the copy")
    parser.add_argument("--relayout", action="store_true",
                        help="write the files again from the copy already in public/ped/, without downloading it")
    args = parser.parse_args()
    if args.relayout:
        relayout()
    else:
        main(args.commit)
