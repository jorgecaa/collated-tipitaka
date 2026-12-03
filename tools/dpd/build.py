"""Build the two extractions of the Digital Pāḷi Dictionary that the reader's server answers from.

  dpd-card.db   the grammar card shown while the mouse rests on a word (scripts/grammar-card.js,
                POST /dpd/cards, server/dpd/card.go):
                  forms      every inflected form DPD knows, with its entries and their parsings
                  headwords  the grammatical fields of every entry
                  roots      the conjugation class and meaning of every root, and its Sanskrit root
  dpd-panel.db  the DPD tab of the dictionary panel (scripts/dpd-panel.js, GET /dpd/entry and
                GET /dpd/part, server/dpd/panel.go):
                  lookup     every word DPD knows (forms, deconstructions, abbreviations, English
                             words of its English-Pāḷi index…), with what it says of it
                  headwords  every entry: its fields, its inflection table and its frequency table
                  families   the root, word, compound, idiom and set families, as DPD writes them
                  roots      every root, with its information and its table of derived words
Both carry an info table (DPD release, source, licence, date built). The inflection, frequency,
family and root tables are HTML that DPD keeps ready in its database; they and the fields of
each entry are kept compressed (zlib), the rest as DPD has it.

Each file is written next to its place as <name>.tmp and checked before it replaces the one
there: the columns read are named one by one, so a DPD release that renames one stops the build
(nothing replaced), and so does a list of fields changed without the statement that names it
(check_fields); the rows of each table may differ by at most 5 % from the file it replaces;
and a few common words must have their entries. Exit status 1 when a check fails.

The DPD data is licensed CC BY-NC-SA 4.0, unlike this repository (CC BY-SA): the extractions are
not committed (.gitignore); they are built on each install from a DPD release (tools/dpd/update.sh,
once a month) or built elsewhere and copied. Only for non-commercial use.

Usage:
  python3 tools/dpd/build.py PATH/TO/dpd.db [OUT_DIR]
OUT_DIR defaults to server-data/db. --no-install writes and checks the .tmp files and leaves them.
"""
import datetime, json, os, re, sqlite3, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "..", "..", "server-data", "db")

SOURCE = "Digital Pāḷi Dictionary, https://dpdict.net"
LICENSE = "CC BY-NC-SA 4.0, https://creativecommons.org/licenses/by-nc-sa/4.0/"
TOLERANCE = 0.05            # how much the rows of a table may differ from the file it replaces
# words whose entries must be there: a release that loses them is not installed
CHECK_WORDS = ["dhammo", "bhikkhave", "gacchati", "evaṃ", "nibbānaṃ", "cittaṃ", "rūpaṃ", "paññā"]

# ---------- the grammar card ----------

# the fields of a root that the card shows next to an entry's root
CARD_ROOT_FIELDS = ["root_group", "root_meaning", "sanskrit_root", "sanskrit_root_class", "sanskrit_root_meaning"]

# the fields of an entry that the card shows
CARD_FIELDS = ["lemma_1", "pos", "grammar", "derived_from", "neg", "verb", "trans", "plus_case",
               "meaning_1", "meaning_lit", "meaning_2", "root_key", "root_sign", "root_base",
               "construction", "derivative", "suffix", "compound_type", "compound_construction",
               "antonym", "synonym", "variant", "commentary", "notes", "sanskrit"]

# ---------- the panel ----------

# what DPD says of a word (lookup), each a JSON text: its entries (ids), roots, deconstructions,
# variant readings, cross references, spelling corrections, parsings, help, abbreviations, English
# words of the English-Pāḷi index and of the other indexes
PANEL_LOOKUP = ["headwords", "roots", "deconstructor", "variant", "see", "spelling", "grammar", "help",
                "abbrev", "abbrev_other", "epd", "rpd", "other"]

# the fields of an entry that the panel shows (inflection and frequency tables apart)
PANEL_FIELDS = ["lemma_1", "lemma_2", "pos", "grammar", "derived_from", "neg", "verb", "trans", "plus_case",
                "meaning_1", "meaning_lit", "meaning_2", "non_ia", "sanskrit", "root_key", "root_sign", "root_base",
                "family_root", "family_word", "family_compound", "family_idioms", "family_set",
                "construction", "derivative", "suffix", "phonetic", "compound_type", "compound_construction",
                "source_1", "sutta_1", "example_1", "source_2", "sutta_2", "example_2",
                "antonym", "synonym", "variant", "var_phonetic", "var_text", "commentary", "notes",
                "cognate", "link", "origin", "stem", "pattern", "ebt_count"]

# the fields of a root that the panel shows (with its two tables, root_info and root_matrix)
PANEL_ROOT_FIELDS = ["root", "root_in_comps", "root_has_verb", "root_group", "root_sign", "root_meaning",
                     "sanskrit_root", "sanskrit_root_meaning", "sanskrit_root_class", "root_example",
                     "dhatupatha_num", "dhatupatha_root", "dhatupatha_pali", "dhatupatha_english",
                     "dhatumanjusa_num", "dhatumanjusa_root", "dhatumanjusa_pali", "dhatumanjusa_english",
                     "dhatumala_root", "dhatumala_pali", "dhatumala_english",
                     "panini_root", "panini_sanskrit", "panini_english", "note", "root_info", "root_matrix"]


def pack(text):
    """text compressed, None for none"""
    return zlib.compress(text.encode(), 9) if text else None


def fresh(path):
    if os.path.exists(path):
        os.remove(path)
    return sqlite3.connect(path)


def check_fields(sql, fields):
    """sql must name every field of the list, in the order of the list: a list changed without
    its statement stops the build, before anything is written."""
    if [w for w in re.findall(r"\w+", sql) if w in fields] != fields:
        sys.exit(f"the statement does not name the fields of the list, in their order: {sql}")


def positions(cursor, names):
    """{name: where it is among the columns of the cursor}. A column the release does not have
    stops the build."""
    columns = [d[0] for d in cursor.description]
    missing = [n for n in names if n not in columns]
    if missing:
        raise sqlite3.OperationalError(f"no such column: {', '.join(missing)}")
    return {n: columns.index(n) for n in names}


def write_info(dst, version):
    dst.executescript("CREATE TABLE info (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    dst.executemany("INSERT INTO info VALUES (?, ?)", [
        ("dpd_release_version", version), ("source", SOURCE), ("license", LICENSE),
        ("built", datetime.date.today().isoformat())])


def build_card(src, path, version):
    create_headwords = "CREATE TABLE headwords (id INTEGER PRIMARY KEY, lemma_1 TEXT NOT NULL, pos TEXT NOT NULL, grammar TEXT NOT NULL, derived_from TEXT NOT NULL, neg TEXT NOT NULL, verb TEXT NOT NULL, trans TEXT NOT NULL, plus_case TEXT NOT NULL, meaning_1 TEXT NOT NULL, meaning_lit TEXT NOT NULL, meaning_2 TEXT NOT NULL, root_key TEXT NOT NULL, root_sign TEXT NOT NULL, root_base TEXT NOT NULL, construction TEXT NOT NULL, derivative TEXT NOT NULL, suffix TEXT NOT NULL, compound_type TEXT NOT NULL, compound_construction TEXT NOT NULL, antonym TEXT NOT NULL, synonym TEXT NOT NULL, variant TEXT NOT NULL, commentary TEXT NOT NULL, notes TEXT NOT NULL, sanskrit TEXT NOT NULL)"
    create_roots = "CREATE TABLE roots (root TEXT PRIMARY KEY, root_group TEXT NOT NULL, root_meaning TEXT NOT NULL, sanskrit_root TEXT NOT NULL, sanskrit_root_class TEXT NOT NULL, sanskrit_root_meaning TEXT NOT NULL) WITHOUT ROWID"
    check_fields(create_headwords, CARD_FIELDS)
    check_fields(create_roots, CARD_ROOT_FIELDS)
    dst = fresh(path)
    # the tables are created with executescript, one statement each
    dst.executescript("CREATE TABLE forms (form TEXT PRIMARY KEY, headwords TEXT NOT NULL, grammar TEXT NOT NULL) WITHOUT ROWID")
    dst.executemany("INSERT INTO forms VALUES (?, ?, ?)", src.execute(
        "SELECT lookup_key, headwords, grammar FROM lookup WHERE headwords != ''"))
    dst.executescript(create_headwords)
    dst.executemany(f"INSERT INTO headwords VALUES ({', '.join('?' * (len(CARD_FIELDS) + 1))})", src.execute(
        f"SELECT id, {', '.join(f'coalesce({f}, {chr(39) * 2})' for f in CARD_FIELDS)} FROM dpd_headwords"))
    dst.executescript(create_roots)
    dst.executemany(f"INSERT INTO roots VALUES ({', '.join('?' * (len(CARD_ROOT_FIELDS) + 1))})", src.execute(
        f"SELECT root, {', '.join(f'coalesce({f}, {chr(39) * 2})' for f in CARD_ROOT_FIELDS)} FROM dpd_roots"))
    write_info(dst, version)
    dst.commit()
    dst.execute("VACUUM")
    dst.close()


def build_panel(src, path, version):
    create_lookup = "CREATE TABLE lookup (key TEXT PRIMARY KEY, headwords TEXT, roots TEXT, deconstructor TEXT, variant TEXT, see TEXT, spelling TEXT, grammar TEXT, help TEXT, abbrev TEXT, abbrev_other TEXT, epd TEXT, rpd TEXT, other TEXT) WITHOUT ROWID"
    check_fields(create_lookup, PANEL_LOOKUP)
    dst = fresh(path)
    dst.executescript(create_lookup)
    dst.executemany(f"INSERT INTO lookup VALUES ({', '.join('?' * (len(PANEL_LOOKUP) + 1))})",
        ([r[0]] + [v or None for v in r[1:]] for r in src.execute(
            f"SELECT lookup_key, {', '.join(PANEL_LOOKUP)} FROM lookup")))
    # lower case, for a word typed with capitals: only the keys that have any
    dst.executescript("CREATE TABLE lower (lower TEXT NOT NULL, key TEXT NOT NULL, PRIMARY KEY (lower, key)) WITHOUT ROWID")
    dst.executemany("INSERT OR IGNORE INTO lower VALUES (?, ?)",
        ((k.lower(), k) for (k,) in src.execute("SELECT lookup_key FROM lookup") if k != k.lower()))
    dst.executescript("CREATE TABLE headwords (id INTEGER PRIMARY KEY, fields BLOB NOT NULL, inflections BLOB, frequency BLOB)")
    # the entries and the roots are read by the name of their columns, whatever their order in DPD
    rows = src.execute("SELECT * FROM dpd_headwords")
    at = positions(rows, ["id"] + PANEL_FIELDS + ["inflections_html", "freq_html"])
    dst.executemany("INSERT INTO headwords VALUES (?, ?, ?, ?)",
        ((r[at["id"]], pack(json.dumps({f: r[at[f]] for f in PANEL_FIELDS if r[at[f]] not in (None, '')}, ensure_ascii=False)),
          pack(r[at["inflections_html"]]), pack(r[at["freq_html"]]))
         for r in rows))
    dst.executescript("CREATE TABLE families (kind TEXT NOT NULL, key TEXT NOT NULL, root TEXT, html BLOB, PRIMARY KEY (kind, key)) WITHOUT ROWID")
    # what DPD says of the members of a root, word, compound, idiom or set family: (key, root, HTML), each read from its table
    def family(kind, rows):
        dst.executemany("INSERT INTO families VALUES (?, ?, ?, ?)", ((kind, r[0], r[1], pack(r[2])) for r in rows))
    family("root", src.execute("SELECT root_family_key, root_key, html FROM family_root"))
    family("word", src.execute("SELECT word_family, NULL, html FROM family_word"))
    family("compound", src.execute("SELECT compound_family, NULL, html FROM family_compound"))
    family("idiom", src.execute("SELECT idiom, NULL, html FROM family_idiom"))
    family("set", src.execute('SELECT "set", NULL, html FROM family_set'))
    dst.executescript("CREATE INDEX families_of_root ON families (root) WHERE root IS NOT NULL")
    dst.executescript("CREATE TABLE roots (root TEXT PRIMARY KEY, fields BLOB NOT NULL) WITHOUT ROWID")
    rows = src.execute("SELECT * FROM dpd_roots")
    at = positions(rows, PANEL_ROOT_FIELDS)
    dst.executemany("INSERT INTO roots VALUES (?, ?)",
        ((r[at["root"]], pack(json.dumps({f: r[at[f]] for f in PANEL_ROOT_FIELDS if r[at[f]] not in (None, '')}, ensure_ascii=False)))
         for r in rows))
    write_info(dst, version)
    dst.commit()
    dst.execute("VACUUM")
    dst.close()


# ---------- the checks ----------


def counts(path, name):
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        if name == "dpd-card.db":
            return {"forms": db.execute("SELECT count(*) FROM forms").fetchone()[0],
                    "headwords": db.execute("SELECT count(*) FROM headwords").fetchone()[0],
                    "roots": db.execute("SELECT count(*) FROM roots").fetchone()[0]}
        return {"lookup": db.execute("SELECT count(*) FROM lookup").fetchone()[0],
                "headwords": db.execute("SELECT count(*) FROM headwords").fetchone()[0],
                "families": db.execute("SELECT count(*) FROM families").fetchone()[0],
                "roots": db.execute("SELECT count(*) FROM roots").fetchone()[0]}
    except sqlite3.Error:
        return None   # an older layout: nothing to compare with
    finally:
        db.close()


def check(new, old, name):
    """what is wrong with the new file, [] if nothing"""
    problems = []
    now = counts(new, name)
    before = counts(old, name) if os.path.exists(old) else None
    for table, n in now.items():
        if not n:
            problems.append(f"{name}: table {table} is empty")
        elif before and before.get(table) and abs(n - before[table]) > TOLERANCE * before[table]:
            problems.append(f"{name}: table {table} has {n} rows, {before[table]} before")
    db = sqlite3.connect(f"file:{new}?mode=ro", uri=True)
    for word in CHECK_WORDS:
        if name == "dpd-card.db":
            row = db.execute("SELECT headwords FROM forms WHERE form = ?", (word,)).fetchone()
        else:
            row = db.execute("SELECT headwords FROM lookup WHERE key = ?", (word,)).fetchone()
        if not row or not json.loads(row[0] or "[]"):
            problems.append(f"{name}: no entries for {word}")
    db.close()
    return problems, now


def main(args):
    install = "--no-install" not in args
    args = [a for a in args if a != "--no-install"]
    if len(args) not in (1, 2):
        sys.exit(__doc__)
    source, out = args[0], os.path.abspath(args[1] if len(args) == 2 else DEFAULT_OUT)
    src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    row = src.execute("SELECT value FROM db_info WHERE key = 'dpd_release_version'").fetchone()
    version = row[0] if row else ""
    built, failed = [], False
    for name, build in (("dpd-card.db", build_card), ("dpd-panel.db", build_panel)):
        path = os.path.join(out, name)
        try:
            build(src, path + ".tmp", version)
        except sqlite3.Error as e:   # a column or table this release does not have
            print(f"{name}: not built: {e}", file=sys.stderr)
            failed = True
            continue
        problems, now = check(path + ".tmp", path, name)
        for p in problems:
            print(p, file=sys.stderr)
        failed = failed or bool(problems)
        built.append((name, path, now))
    if failed:
        print("nothing replaced: the files built are left as .tmp", file=sys.stderr)
        return 1
    for name, path, now in built:
        if install:
            os.replace(path + ".tmp", path)
        size = os.path.getsize(path if install else path + ".tmp") / 1e6
        print(f"{path if install else path + '.tmp'}: DPD {version or '?'}, "
              f"{', '.join(f'{n} {t}' for t, n in now.items())}, {size:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
