"""Convert the Pāli–Spanish StarDict edition into the reader's lemma index."""

import argparse
import gzip
import json
import re
import struct
import unicodedata
from html.parser import HTMLParser
from pathlib import Path


class DefinitionText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        if tag == "br":
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in ("p", "div"):
            self.parts.append(" ")

    def text(self):
        return unicodedata.normalize("NFC", " ".join("".join(self.parts).split()))


def plain_text(markup):
    parser = DefinitionText()
    parser.feed(markup)
    parser.close()
    return parser.text()


def lemma_key(word):
    return unicodedata.normalize("NFC", word.strip().lower()).replace("ṁ", "ṃ")


def read_stardict(directory):
    stem = directory / "pali-espanol"
    metadata = dict(line.split("=", 1) for line in stem.with_suffix(".ifo").read_text(
        encoding="utf-8").splitlines() if "=" in line)
    if metadata["sametypesequence"] != "h" or metadata.get("idxoffsetbits", "32") != "32":
        raise ValueError("Expected StarDict HTML definitions with 32-bit offsets")

    index = stem.with_suffix(".idx").read_bytes()
    data_file = stem.with_suffix(".dict")
    data = data_file.read_bytes() if data_file.exists() else gzip.decompress(
        stem.with_suffix(".dict.dz").read_bytes())
    if len(index) != int(metadata["idxfilesize"]):
        raise ValueError("The StarDict index size does not match its metadata")

    entries = {}
    cursor = count = 0
    while cursor < len(index):
        end = index.index(0, cursor)
        key = lemma_key(index[cursor:end].decode("utf-8"))
        offset, size = struct.unpack_from(">II", index, end + 1)
        if offset + size > len(data):
            raise ValueError(f"Definition outside the StarDict data for {key}")
        markup = data[offset:offset + size].decode("utf-8")
        heading = re.match(r"\s*<b>(.*?)</b>", markup, re.DOTALL | re.IGNORECASE)
        if heading and lemma_key(plain_text(heading[1])) == key:
            markup = markup[heading.end():]
        definition = plain_text(markup)
        if definition:
            definitions = entries.setdefault(key, [])
            if definition not in definitions:
                definitions.append(definition)
        cursor = end + 9
        count += 1

    if count != int(metadata["wordcount"]):
        raise ValueError("The StarDict entry count does not match its metadata")
    return entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    entries = read_stardict(args.source)
    args.output.write_text(json.dumps(entries, ensure_ascii=False, sort_keys=True,
                                     separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Imported {len(entries)} Pāli–Spanish lemmas")


if __name__ == "__main__":
    main()
