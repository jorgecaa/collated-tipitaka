"""Prepare the pages of the national editions that the apparatus popup shows.

Each apparatus entry gives the page its reading is on (tools/collation-import/build.mjs, `facs`):
  Ee  Pali Text Society    pts:<book>:<volume>:<page>, e.g. pts:MN:I:1     (a scan)
  Ce  Buddha Jayanti       bjt:<file>:<page>, e.g. bjt:mn-1:2              (a scan)
  Se  Thai (Syāmaraṭṭha)   se:<volume>:<page>[#<words>], e.g. se:25:324#21   (a scan)
  Ke  Cambodian            ke:<volume>:<page>[?], e.g. ke:20:1              (a scan)

The foureditions project and the scan PDFs are only read:
  - the PTS pages it has rendered (outputs/escaneos-pts/<book>/<volume>/<page>.jpg): the pages the
    apparatus cites are copied to OUT/pts/, served by the reader's server as they are;
  - the rules that turn a BJT key into a page image of pitaka.lk (data/manifests/escaneos.json, "bjt" and
    "url_bjt"): written to OUT/bjt.json; the server fetches those pages from pitaka.lk when
    they are asked for, and keeps none;
  - the 45 Siam Rath PDFs (SE_SCANS: clra58_0001.pdf through clra58_0045.pdf). Their decimal
    page labels give the printed page numbers, with a separate label sequence after some page
    gaps. Render the numbered canonical pages as JPEGs in OUT/se/<volume>/<page>.jpg. The BUDSIR
    text in foureditions gives the last canonical page of each volume before the indexes.
  - the Cambodian pages from the born-digital PDFs of the edition that foureditions' Khmer text was
    extracted from (KE_SCANS: the bedok_downloads folder of the project «Edición de Camboya
    (Pali-Camboyano)», one PDF per volume, named as data/raw/khmer/ke-volumes.json): that text
    (data/raw/khmer/canon/<volume id>.json) gives the PDF page of each printed Pāli page
    (`pdf_page` of its `edition_page`), so the page the collation cites is the page shown. Each
    cited page is rendered with pdftoppm at 200 dpi, in black and white, to
    OUT/ke/<volume>/<page>.png. A page without a PDF page is left out ("not available").
OUT (server-data/edition-scans by default) is not committed: built here and copied to each
install, like the FTS index.

Usage:
  python3 tools/edition-scans/build.py FOUREDITIONS_DIR [OUT] [--se-scans SE_SCANS] [--ke-scans KE_SCANS]
Omit a scan source to leave its files alone. Thai extraction requires PyMuPDF.
"""
import argparse, glob, json, os, re, shutil, subprocess, tempfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from multiprocessing import get_context

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "..")
DEFAULT_OUT = os.path.join(APP, "server-data", "edition-scans")


def pts_media_policy():
    with open(os.path.join(APP, "server", "editionscans", "pts-media.json"), encoding="utf-8") as file:
        return json.load(file)


def cited_keys():
    keys = {"Ee": set(), "Ce": set(), "Se": set(), "Ke": set(), "Ms": set()}
    source = os.path.join(APP, "public", "apparatus")
    for path in glob.glob(os.path.join(source, "*.json")):
        with open(path, encoding="utf-8") as f:
            for entries in json.load(f).values():
                for entry in entries:
                    facs = entry[7] if len(entry) > 7 else {}
                    for ed in keys:
                        if facs.get(ed):
                            keys[ed].add(facs[ed])
    return keys


# "se:25:324#30..25:325#2" → the pages it is on: [(25, 324), (25, 325)]
def se_pages(key):
    return [tuple(int(x) for x in part.split("#")[0].split(":")) for part in key[len("se:"):].split("..")]


def se_pdf_pages(document, last_page):
    labels = sorted(document.get_page_labels(), key=lambda label: label["startpage"])
    pages = {}
    for label, following in zip(labels, labels[1:] + [{"startpage": len(document)}]):
        if label.get("style") != "D" or label.get("prefix"):
            continue
        for index in range(label["startpage"], following["startpage"]):
            number = label["firstpagenum"] + index - label["startpage"]
            if number > last_page:
                break
            # Volume 33's unnumbered divider inherits 403 from the preceding range.
            # The next PDF page explicitly starts the range at the printed 403.
            previous = pages.get(number)
            if previous is not None and (index != label["startpage"] or previous != index - 1):
                raise ValueError(f"{document.name}: duplicate printed page {number}")
            pages[number] = index
    if 1 not in pages or last_page not in pages:
        raise ValueError(f"{document.name}: PDF labels must cover printed pages 1 and {last_page}")
    return pages


def render_se(job):
    import fitz

    pdf, directory, last_page = job
    os.makedirs(directory, exist_ok=True)
    written = 0
    with fitz.open(pdf) as document:
        pages = se_pdf_pages(document, last_page)
        for number, index in pages.items():
            destination = os.path.join(directory, f"{number}.jpg")
            if os.path.isfile(destination) and os.path.getsize(destination) > 0:
                continue
            page = document[index].get_pixmap(dpi=200)
            temporary = None
            try:
                with tempfile.NamedTemporaryFile(dir=directory, suffix=".part", delete=False) as file:
                    temporary = file.name
                    file.write(page.tobytes("jpeg", jpg_quality=82))
                os.chmod(temporary, 0o644)
                os.replace(temporary, destination)
            finally:
                if temporary and os.path.exists(temporary):
                    os.unlink(temporary)
            written += 1
    return set(pages), written


def build_se(foureditions, out, keys, scans):
    canonical = os.path.join(foureditions, "data", "raw", "Canonical")
    jobs = []
    for volume in range(1, 46):
        [text] = glob.glob(os.path.join(canonical, f"{volume:02d}-*.txt"))
        with open(text, "rb") as file:
            last_page = max(map(int, re.findall(rb"^page number: (\d+)", file.read(), re.M)))
        pdf = os.path.join(scans, f"clra58_{volume:04d}.pdf")
        if not os.path.isfile(pdf):
            raise FileNotFoundError(pdf)
        jobs.append((pdf, os.path.join(out, "se", str(volume)), last_page))
    available = set()
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1), mp_context=get_context('spawn')) as pool:
        for volume, (pages, written) in enumerate(pool.map(render_se, jobs), 1):
            available.update((volume, number) for number in pages)
            print(f"Se {volume:02d}: {len(pages)} pages ({written} rendered)", flush=True)
    cited = {page for key in keys for page in se_pages(key)}
    missing = sorted(cited - available)
    print(f"Se: {len(available)} scan images in {out}/se, {len(cited) - len(missing)}/{len(cited)} cited pages covered")
    if missing:
        print("Se: cited pages without PDF labels: " + ", ".join(f"{v}:{p}" for v, p in missing))


def render_ke(pdf, pdf_page, dst):
    from PIL import Image
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["pdftoppm", "-r", "200", "-gray", "-f", str(pdf_page), "-l", str(pdf_page), pdf, d + "/p"],
                       check=True, capture_output=True)
        page = Image.open(glob.glob(d + "/p*")[0])
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        page.point(lambda x: 255 if x > 150 else 0, "1").save(dst + ".part", "PNG", optimize=True)
        os.replace(dst + ".part", dst)


def build_ke(foureditions, out, keys, scans):
    khmer = os.path.join(foureditions, "data", "raw", "khmer")
    with open(os.path.join(khmer, "ke-volumes.json"), encoding="utf-8") as f:
        volumes = {v["number"]: v for v in json.load(f)["volumes"]}
    pages = sorted({tuple(int(x) for x in key[len("ke:"):].rstrip("?").split(":")) for key in keys})
    pdf_pages = {}                  # volume → {printed Pāli page: PDF page}
    todo, missing = [], 0
    for vol, n in pages:
        v = volumes.get(vol)
        if v and vol not in pdf_pages:
            with open(os.path.join(khmer, "canon", v["canonical_file"]), encoding="utf-8") as f:
                pdf_pages[vol] = {}
                for page in json.load(f)["pali"]:
                    if isinstance(page.get("edition_page"), int):
                        pdf_pages[vol].setdefault(page["edition_page"], page["pdf_page"])
        pdf_page = pdf_pages.get(vol, {}).get(n)
        pdf = v and os.path.join(scans, v["file"])
        if not pdf_page or not os.path.exists(pdf):
            missing += 1
            continue
        dst = os.path.join(out, "ke", str(vol), f"{n}.png")
        if not os.path.exists(dst):
            todo.append((pdf, pdf_page, dst))
    with ThreadPoolExecutor(os.cpu_count() or 4) as ex:
        list(ex.map(lambda job: render_ke(*job), todo))
    size = sum(os.path.getsize(p) for p in glob.glob(os.path.join(out, "ke", "*", "*.png")))
    print(f"Ke: {len(keys)} cited readings on {len(pages)} pages, {len(pages) - missing} in {out}/ke "
          f"({len(todo)} rendered now, {size / 1e6:.0f} MB), {missing} without a PDF page")


def build(foureditions, out, se_scans=None, ke_scans=None):
    keys = cited_keys()
    blocked_scans = set(pts_media_policy()["blockedScans"])
    copied = missing = withheld = 0
    for key in sorted(keys["Ee"]):
        _, book, volume, page = key.split(":")
        if f"{book}:{volume}" in blocked_scans:
            withheld += 1
            continue
        src = os.path.join(foureditions, "outputs", "escaneos-pts", book, volume, f"{page}.jpg")
        dst = os.path.join(out, "pts", book, volume, f"{page}.jpg")
        if not os.path.exists(src):
            missing += 1
            continue
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(src):
            shutil.copyfile(src, dst)
        copied += 1
    with open(os.path.join(foureditions, "data", "manifests", "escaneos.json"), encoding="utf-8") as f:
        manifest = json.load(f)
    books = {name: {k: rule[k] for k in ("bookId", "prefijo", "desfase")} for name, rule in manifest["bjt"].items()}
    bjt_files = {key.split(":")[1] for key in keys["Ce"]}
    without_rule = sorted(bjt_files - set(books))
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "bjt.json"), "w", encoding="utf-8") as f:
        json.dump({"url": manifest["url_bjt"], "books": books}, f, ensure_ascii=False)
    print(f"Ee: {len(keys['Ee'])} cited pages, {copied} copied or present, {missing} without a scan, {withheld} withheld")
    print(f"Ce: {len(keys['Ce'])} cited pages in {len(bjt_files)} files, rules for {len(books)} files"
          + (f", no rule for {', '.join(without_rule)}" if without_rule else ""))
    if se_scans:
        build_se(foureditions, out, keys["Se"], se_scans)
    if ke_scans:
        build_ke(foureditions, out, keys["Ke"], ke_scans)
    else:
        print(f"Ke: {len(keys['Ke'])} cited readings; no --ke-scans, not built")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("foureditions")
    parser.add_argument("out", nargs="?", default=DEFAULT_OUT)
    parser.add_argument("--se-scans")
    parser.add_argument("--ke-scans")
    args = parser.parse_args()
    build(args.foureditions, args.out, args.se_scans, args.ke_scans)
