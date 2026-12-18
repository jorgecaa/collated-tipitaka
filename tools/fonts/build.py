"""Cut the interface fonts into the parts the reader downloads.

Noto Sans (the interface and the Roman Pali text) is split the way Google Fonts serves it, by
unicode-range: "latin" (ASCII, Latin-1, common punctuation, and here also the letters of Roman
Pali and Sanskrit, so that a Pali word is drawn from one file and keeps its kerning), "latin-ext"
(the IPA of DPD's entries and the rest of Latin) and "rest" (Greek, Cyrillic, Vietnamese, symbols...).
The browser downloads a part only when a page has one of its characters, so a reader of the
English or Roman interface gets about 75 kB per face instead of 200 kB. Writes
fonts/noto-sans/NotoSans-<Face>.<part>.woff2 and the @font-face rules between the markers
in styles/font-styles.css.

The Roman Pali text in the dark theme is drawn at weight 350 (styles/common-styles.css), lighter
than the regular 400, since light letters on a dark ground look heavier than dark on light; in the
light theme at 420, a little heavier than 400, whose strokes look faint at the size of the text
(2026-12-12). Both are made the same way (below, for 350). The
static faces have no such weight, so it is an instance at wght 350 of Noto Sans' variable font
(tools/fonts/source/noto-sans/NotoSans-Variable*.woff2: the googlefonts/variable-ttf fonts of the
release NotoSans-v2.015 of github.com/notofonts/latin-greek-cyrillic, the version of the static
faces, only compressed to WOFF2), cut to the "latin" part, which has the Roman Pali letters, and
the "latin-ext" part, for the rarer letters of the notes, since a face of weight 350 that lacks a
letter would leave it to the next family, not to the 400 face:
fonts/noto-sans/NotoSans-350{,Italic}.{latin,latin-ext}.woff2, in the same family at font-weight 350, so that
bold inside the text still takes the 700 face and a page that never asks for 350 (the light
theme, the other scripts) never downloads it.

Playball (the title, "A Collated Tipiṭaka") keeps only the letters of the title:
fonts/playball/Playball-Regular.title.woff2. Gentium Plus (the translation under each
paragraph) is copied whole, as it is in tools/fonts/source/gentium-plus/: its licence reserves
the names "Gentium" and "SIL", and a cut copy would be a Modified Version that may not keep them
(OFL FAQ 2.5-2.8); those files are the TTFs of github.com/google/fonts (ofl/gentiumplus, commit
cc5661d4) only compressed to WOFF2, without transforming the glyph tables, so that every table but
head (its checksum and the flag WOFF2 sets) is the same byte for byte (FAQ 2.2.1). Its
unicode-range is all the font has, so that a translation in a script it lacks (Hindi, Thai...)
downloads nothing. Charis SIL (the translation under each paragraph since 2026-12-12; Gentium Plus
stays for the editorial documents) is served whole in the same way and for the same reason
(Reserved Font Names "Charis" and "SIL"): tools/fonts/source/charis-sil/ holds the TTFs of Charis
SIL 6.200 (Fedora's sil-charis-fonts, as SIL publishes them) compressed to WOFF2 in that way, with
its OFL. The licences are copied next to the fonts; their rules go between their own
markers in styles/font-styles.css. Playball comes from the same commit (ofl/playball).

The icons are Lucide (lucide.dev, ISC; the icons it took from Feather, MIT), drawn from the icon
font of the npm package lucide-static, kept in tools/fonts/source/lucide/ with its codepoints.json
(name -> code) and LICENSE. The font keeps only the icons the reader uses: the icon-<name>
classes in scripts/, index.html, the help pages and server/dop/embed/, and the glyph codes
("\\exxx") in styles/*.css. Writes fonts/lucide/lucide.woff2, its LICENSE, and, between the
markers in styles/icons.css, its @font-face and one rule per icon used. An icon- name that is
neither a Lucide icon nor a modifier (icon-fw) stops the build, so a misspelled or new name is not
silently left without its glyph. Build an icon name from pieces in the code and this script cannot
see it: write names whole.

The full fonts are kept in tools/fonts/source/. Run again after adding an icon or changing a font:
  python3 tools/fonts/build.py
Needs fontTools with brotli (pip install fonttools brotli).
"""
import copy, glob, json, os, pathlib, re, shutil, sys, tempfile
from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
SOURCE = os.path.join(HERE, "source")

# Google Fonts' ranges for Noto Sans (as in fonts.googleapis.com/css2?family=Noto+Sans)
LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
# the letters of Roman Pali (scripts/pali-script.js) and of Sanskrit (the MW tab), both cases,
# and the combining macron and dot below: kept with "latin"
PALI = ("U+0100-0101,U+012A-012B,U+015A-015B,U+015E-015F,U+016A-016B,U+0304,U+0323,U+1E0C-1E0D,U+1E24-1E25,"
        "U+1E36-1E39,U+1E40-1E47,U+1E5A-1E5D,U+1E62-1E63,U+1E6C-1E6D")
# the faces drawn from the variable font: file, source file, weight, style
LIGHT_FACES = [("350", "NotoSans-Variable.woff2", 350, "normal"), ("350Italic", "NotoSans-VariableItalic.woff2", 350, "italic"),
               # the Roman Pali text in the light theme, a little heavier than the regular 400 (2026-12-12;
               # 450 at first, too heavy)
               ("420", "NotoSans-Variable.woff2", 420, "normal"), ("420Italic", "NotoSans-VariableItalic.woff2", 420, "italic")]
FACES = [  # file, weight, style
    ("Regular", "400", "normal"), ("Italic", "400", "italic"),
    ("SemiBold", "600", "normal"), ("SemiBoldItalic", "600", "italic"),
    ("Bold", "700 900", "normal"), ("BoldItalic", "700 900", "italic"),
]
BEGIN = "/* Noto Sans: generated by tools/fonts/build.py, do not edit */"
END = "/* end of Noto Sans */"
OWN_BEGIN = "/* Playball and Gentium Plus: generated by tools/fonts/build.py, do not edit */"
OWN_END = "/* end of Playball and Gentium Plus */"
TITLE = "A Collated Tipi\u1E6Daka"   # the title bar (index.html)
GENTIUM_FACES = [  # file, weight, style
    ("Regular", "400", "normal"), ("Italic", "400", "italic"), ("Bold", "700", "normal"), ("BoldItalic", "700", "italic"),
]
CHARIS_FACES = GENTIUM_FACES
CSS_PATH = os.path.join(ROOT, "styles", "font-styles.css")

ICON_CSS_PATH = os.path.join(ROOT, "styles", "icons.css")
ICON_MODIFIERS = {"icon-fw"}
ICON_BEGIN = "/* Lucide: generated by tools/fonts/build.py, do not edit */"
ICON_END = "/* end of Lucide */"


def codepoints(ranges):
    out = set()
    for part in ranges.split(","):
        a, _, b = part.strip()[2:].partition("-")
        out.update(range(int(a, 16), int(b or a, 16) + 1))
    return out


def as_ranges(cps):
    cps, out, i = sorted(cps), [], 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1:
            j += 1
        out.append(f"U+{cps[i]:04X}" + (f"-{cps[j]:04X}" if j > i else ""))
        i = j + 1
    return ",".join(out)


def cut(src, cps, dst, drop=()):
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]   # kerning, ligatures and the rest, as in the full font
    options.drop_tables += list(drop)
    options.name_IDs = ["*"]          # keep the names, with the copyright and licence notices
    options.notdef_outline = True
    font = TTFont(src)
    for table in drop:
        if table in font:
            del font[table]
    sub = subset.Subsetter(options)
    sub.populate(unicodes=cps)
    sub.subset(font)
    # the whole font's extremes, not those of the part: browsers size some boxes with them (the
    # default width of a text field grows with the widest glyph), so each part lays out as the
    # whole font did
    whole = TTFont(src)
    for table, fields in (("hhea", ("advanceWidthMax", "minLeftSideBearing", "minRightSideBearing", "xMaxExtent")),
                          ("head", ("xMin", "yMin", "xMax", "yMax"))):
        for field in fields:
            setattr(font[table], field, getattr(whole[table], field))
    font.recalcBBoxes = False
    font.flavor = "woff2"
    font.save(dst)
    return os.path.getsize(dst)


def noto_sans():
    out_dir = os.path.join(ROOT, "fonts", "noto-sans")
    pali = codepoints(PALI)
    latin, latin_ext = codepoints(LATIN) | pali, codepoints(LATIN_EXT) - pali
    rules = [BEGIN, "/* SIL OFL, see fonts/noto-sans/OFL.txt: the interface and the Roman Pāḷi text, in parts the browser downloads only when a page has their characters */"]
    for face, weight, style in FACES:
        src = os.path.join(SOURCE, "noto-sans", f"NotoSans-{face}.woff2")
        cmap = set(TTFont(src).getBestCmap())
        parts = [("latin", as_ranges(latin), latin), ("latin-ext", as_ranges(latin_ext), latin_ext)]
        rest = cmap - latin - latin_ext
        parts.append(("rest", as_ranges(rest), rest))
        sizes = []
        for name, ranges, cps in parts:
            file = f"NotoSans-{face}.{name}.woff2"
            sizes.append(cut(src, cps & cmap, os.path.join(out_dir, file)) // 1024)
            rules.append(f"@font-face {{ font-family: 'Noto Sans'; font-weight: {weight}; font-style: {style}; font-display: swap; "
                         f"src: url('../fonts/noto-sans/{file}') format('woff2'); unicode-range: {ranges}; }}")
        print(f"Noto Sans {face}: {os.path.getsize(src) // 1024} kB -> latin {sizes[0]} kB, latin-ext {sizes[1]} kB, rest {sizes[2]} kB")
    rules.append("/* the Roman Pāḷi text: instances of the variable font at wght 350 (the dark theme) and 420 (the light one), their \"latin\" and \"latin-ext\" parts */")
    for face, source, weight, style in LIGHT_FACES:
        variable = TTFont(os.path.join(SOURCE, "noto-sans", source))
        static = instancer.instantiateVariableFont(variable, {"wght": weight, "wdth": 100})
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, f"NotoSans-{face}.ttf")
            static.flavor = None
            static.save(src)
            cmap = set(TTFont(src).getBestCmap())
            sizes = []
            for name, cps in (("latin", latin), ("latin-ext", latin_ext)):
                file = f"NotoSans-{face}.{name}.woff2"
                sizes.append(cut(src, cps & cmap, os.path.join(out_dir, file)) // 1024)
                rules.append(f"@font-face {{ font-family: 'Noto Sans'; font-weight: {weight}; font-style: {style}; font-display: swap; "
                             f"src: url('../fonts/noto-sans/{file}') format('woff2'); unicode-range: {as_ranges(cps)}; }}")
        print(f"Noto Sans {face}: latin {sizes[0]} kB, latin-ext {sizes[1]} kB")
    rules.append(END)
    write_rules(BEGIN, END, rules)


# the rules between the markers begin and end of styles/font-styles.css
def write_rules(begin, end_marker, rules, path=CSS_PATH):
    css = open(path, encoding="utf8").read()
    start, end = css.find(begin), css.find(end_marker)
    if start < 0 or end < 0:
        sys.exit(f"{path}: the markers {begin!r} and {end_marker!r} are missing")
    pathlib.Path(path).write_text(css[:start] + "\n".join(rules) + css[end + len(end_marker):], encoding="utf8")


# Playball has no ṭ (U+1E6D), only t and the combining dot below. Chromium puts the two together;
# Firefox takes the whole letter from the next font instead. So the letter is added, made of the two, the
# dot where the font's own marks put it (GPOS: 13 units up), with the width and the kerning of t.
def with_t_dot_below(src, dst):
    font = TTFont(src)
    cmap, name = font.getBestCmap(), "uni1E6D"
    t, dot = cmap[0x74], cmap[0x323]
    pen = TTGlyphPen(font.getGlyphSet())
    pen.addComponent(t, (1, 0, 0, 1, 0, 0))
    pen.addComponent(dot, (1, 0, 0, 1, 0, 13))
    font["glyf"][name] = pen.glyph()
    font["hmtx"][name] = font["hmtx"][t]
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[0x1E6D] = name
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            if sub.LookupType != 2:
                continue
            if sub.Format == 1:
                for pairs in sub.PairSet:
                    pairs.PairValueRecord += [copy_pair(p, name) for p in pairs.PairValueRecord if p.SecondGlyph == t]
                    pairs.PairValueRecord.sort(key=lambda p: font.getGlyphID(p.SecondGlyph))
                if t in sub.Coverage.glyphs:
                    sub.PairSet.append(sub.PairSet[sub.Coverage.glyphs.index(t)])   # the new glyph is the last one
                    sub.Coverage.glyphs.append(name)
            else:
                for classes in (sub.ClassDef1.classDefs, sub.ClassDef2.classDefs):
                    if t in classes:
                        classes[name] = classes[t]
                if t in sub.Coverage.glyphs:
                    sub.Coverage.glyphs.append(name)
    font.save(dst)


def copy_pair(pair, second):
    pair = copy.copy(pair)
    pair.SecondGlyph = second
    return pair


def own_fonts():
    rules = [OWN_BEGIN]
    # Playball: the letters of the title
    out_dir = os.path.join(ROOT, "fonts", "playball")
    os.makedirs(out_dir, exist_ok=True)
    src = os.path.join(SOURCE, "playball", "Playball-Regular.ttf")
    cps = {ord(c) for c in TITLE}
    with tempfile.TemporaryDirectory() as tmp:
        whole = os.path.join(tmp, "Playball-Regular.ttf")
        with_t_dot_below(src, whole)
        size = cut(whole, cps, os.path.join(out_dir, "Playball-Regular.title.woff2"))
    shutil.copyfile(os.path.join(SOURCE, "playball", "OFL.txt"), os.path.join(out_dir, "OFL.txt"))
    rules.append("/* SIL OFL, see fonts/playball/OFL.txt: the title, only its letters */")
    rules.append(f"@font-face {{ font-family: 'Playball'; font-weight: 400; font-style: normal; font-display: swap; "
                 f"src: url('../fonts/playball/Playball-Regular.title.woff2') format('woff2'); unicode-range: {as_ranges(cps)}; }}")
    print(f"Playball: {os.path.getsize(src) // 1024} kB -> title {size / 1024:.1f} kB")
    # Gentium Plus: whole, as it is
    out_dir = os.path.join(ROOT, "fonts", "gentium-plus")
    os.makedirs(out_dir, exist_ok=True)
    rules.append("/* SIL OFL, see fonts/gentium-plus/OFL.txt (Reserved Font Names \"Gentium\" and \"SIL\": served whole, "
                 "not cut): the editorial documents */")
    for face, weight, style in GENTIUM_FACES:
        file = f"GentiumPlus-{face}.woff2"
        src = os.path.join(SOURCE, "gentium-plus", file)
        shutil.copyfile(src, os.path.join(out_dir, file))
        ranges = as_ranges(set(TTFont(src).getBestCmap()))
        rules.append(f"@font-face {{ font-family: 'Gentium Plus'; font-weight: {weight}; font-style: {style}; font-display: swap; "
                     f"src: url('../fonts/gentium-plus/{file}') format('woff2'); unicode-range: {ranges}; }}")
        print(f"Gentium Plus {face}: {os.path.getsize(src) // 1024} kB, whole")
    shutil.copyfile(os.path.join(SOURCE, "gentium-plus", "OFL.txt"), os.path.join(out_dir, "OFL.txt"))
    # Charis SIL: whole, as it is
    out_dir = os.path.join(ROOT, "fonts", "charis-sil")
    os.makedirs(out_dir, exist_ok=True)
    rules.append("/* SIL OFL, see fonts/charis-sil/OFL.txt (Reserved Font Names \"Charis\" and \"SIL\": served whole, "
                 "not cut): the translation under each paragraph, downloaded only when one is shown */")
    for face, weight, style in CHARIS_FACES:
        file = f"CharisSIL-{face}.woff2"
        src = os.path.join(SOURCE, "charis-sil", file)
        shutil.copyfile(src, os.path.join(out_dir, file))
        ranges = as_ranges(set(TTFont(src).getBestCmap()))
        rules.append(f"@font-face {{ font-family: 'Charis SIL'; font-weight: {weight}; font-style: {style}; font-display: swap; "
                     f"src: url('../fonts/charis-sil/{file}') format('woff2'); unicode-range: {ranges}; }}")
        print(f"Charis SIL {face}: {os.path.getsize(src) // 1024} kB, whole")
    shutil.copyfile(os.path.join(SOURCE, "charis-sil", "OFL.txt"), os.path.join(out_dir, "OFL.txt"))
    rules.append(OWN_END)
    write_rules(OWN_BEGIN, OWN_END, rules)


def icons():
    src_dir = os.path.join(SOURCE, "lucide")
    glyph = json.load(open(os.path.join(src_dir, "codepoints.json"), encoding="utf8"))
    files = (glob.glob(os.path.join(ROOT, "scripts", "*.js")) + [os.path.join(ROOT, "index.html")]
             + glob.glob(os.path.join(ROOT, "public", "*.html")) + glob.glob(os.path.join(ROOT, "server", "dop", "embed", "*")))
    code = "".join(open(f, encoding="utf8").read() for f in files if os.path.isfile(f))
    names = set(re.findall(r"(?<![\w-])icon-[a-z0-9]+(?:-[a-z0-9]+)*", code)) - ICON_MODIFIERS
    unknown = sorted(n for n in names if n[len("icon-"):] not in glyph)
    if unknown:
        sys.exit("not Lucide icons: " + ", ".join(unknown))
    cps = {glyph[n[len("icon-"):]] for n in names}
    own = "".join(open(f, encoding="utf8").read() for f in glob.glob(os.path.join(ROOT, "styles", "*.css")))
    own = own[:own.find(ICON_BEGIN)] + own[own.find(ICON_END):] if ICON_BEGIN in own else own
    cps |= {int(c, 16) for c in re.findall(r'"\\(e[0-9a-fA-F]{3})"', own)}
    out_dir = os.path.join(ROOT, "fonts", "lucide")
    os.makedirs(out_dir, exist_ok=True)
    src = os.path.join(src_dir, "lucide.woff2")
    # its GSUB (ligatures of the icon names, which the reader does not use) is malformed in
    # lucide-static and fontTools cannot read it
    size = cut(src, cps, os.path.join(out_dir, "lucide.woff2"), drop=("GSUB",))
    shutil.copyfile(os.path.join(src_dir, "LICENSE"), os.path.join(out_dir, "LICENSE"))
    rules = [ICON_BEGIN, "/* ISC (and MIT for the icons from Feather), see fonts/lucide/LICENSE */",
             "@font-face { font-family: 'lucide'; font-weight: normal; font-style: normal; font-display: block; "
             "src: url('../fonts/lucide/lucide.woff2') format('woff2'); }"]
    for n in sorted(names):
        rules.append(f'.{n}::before {{ content: "\\{glyph[n[len("icon-"):]]:x}"; }}')
    rules.append(ICON_END)
    write_rules(ICON_BEGIN, ICON_END, rules, ICON_CSS_PATH)
    print(f"Lucide: {os.path.getsize(src) // 1024} kB -> {size // 1024} kB, {len(names)} icons by name, {len(cps)} glyphs")


if __name__ == "__main__":
    noto_sans()
    own_fonts()
    icons()
