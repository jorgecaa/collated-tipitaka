"""Build the Spanish grammar-card extraction using the dpd-db-es overlay.

Run with dpd-db-es as the working directory and on PYTHONPATH, using its Python
environment. Pass the destination dpd-card-es.db as the only argument.
"""

import argparse
import hashlib
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, load_only

from build import build_card, check
from db.models import DpdHeadword, DpdRoot
from tools import spanish

CARD_SCHEMA_VERSION = "2"


def open_source(uri: str) -> sqlite3.Connection:
    return sqlite3.connect(uri, uri=True)


def apply_translations(uri: str, output: sqlite3.Connection) -> None:
    engine = create_engine("sqlite://", creator=lambda: open_source(uri))
    with Session(engine) as session:
        query = select(DpdHeadword).options(load_only(
            DpdHeadword.lemma_1, DpdHeadword._meaning_1, DpdHeadword._meaning_lit,
            DpdHeadword._meaning_2, DpdHeadword._notes, DpdHeadword.pos,
            DpdHeadword.construction, DpdHeadword.origin, DpdHeadword.root_key,
            DpdHeadword.root_base, DpdHeadword.root_sign, DpdHeadword.family_root,
            DpdHeadword.family_word,
        )).execution_options(yield_per=1000)
        output.executemany(
            "UPDATE headwords SET meaning_1=?, meaning_lit=?, meaning_2=?, notes=? WHERE id=?",
            ((word.meaning_1 or "", word.meaning_lit or "", word.meaning_2 or "",
              word.notes or "", word.id) for word in session.scalars(query)),
        )
        output.executemany(
            "UPDATE roots SET root_meaning=?, sanskrit_root_meaning=? WHERE root=?",
            ((root.root_meaning or "", root.sanskrit_root_meaning or "", root.root)
             for root in session.scalars(select(DpdRoot))),
        )


def current(path: Path, version: str, digest: str) -> bool:
    if not path.is_file():
        return False
    with closing(open_source(f"{path.as_uri()}?mode=ro")) as database:
        info = dict(database.execute("SELECT key, value FROM info"))
    return (info.get("dpd_release_version") == version
            and info.get("dpd_es_digest") == digest
            and info.get("dpd_es_card_schema") == CARD_SCHEMA_VERSION)


def main(path: Path) -> None:
    if path.suffix != ".db" or not path.parent.is_dir():
        raise ValueError(f"{path}: pass the path of the dpd-card-es.db to write, in a directory that exists")
    if not spanish.is_active() or not spanish.load():
        raise ValueError("Enable the dpd-db-es overlay and build dpd_es.db first")
    with spanish.SIDECAR_PATH.open("rb") as sidecar:
        digest = hashlib.file_digest(sidecar, "sha256").hexdigest()
    uri = Path("dpd.db").resolve().as_uri() + "?mode=ro&immutable=1"
    with closing(open_source(uri)) as source:
        version, = source.execute(
            "SELECT value FROM db_info WHERE key = 'dpd_release_version'"
        ).fetchone()
        if current(path, version, digest):
            print(f"Spanish DPD grammar cards are current ({version})")
            return
        with TemporaryDirectory(prefix=".dpd-card-es-", dir=path.parent) as work:
            extracted = Path(work) / path.name
            build_card(source, extracted, version)
            with closing(sqlite3.connect(extracted)) as output, output:
                # Preserve the English DPD meaning from this same release before applying
                # the Spanish overlay. Entry IDs can change between releases.
                output.execute("ALTER TABLE headwords ADD COLUMN meaning_en TEXT NOT NULL DEFAULT ''")
                output.execute("UPDATE headwords SET meaning_en = CASE WHEN meaning_1 != '' THEN meaning_1 ELSE meaning_2 END")
                apply_translations(uri, output)
                output.execute("INSERT INTO info VALUES ('dpd_es_digest', ?)", (digest,))
                output.execute("INSERT INTO info VALUES ('dpd_es_card_schema', ?)", (CARD_SCHEMA_VERSION,))
            problems, _ = check(extracted, path, "dpd-card.db")
            if problems:
                raise ValueError("\n".join(problems))
            os.replace(extracted, path)
    print(f"Installed Spanish DPD grammar cards ({version}) at {path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build the Spanish grammar-card extraction, dpd-card-es.db.")
    parser.add_argument("destination", type=Path, help="the dpd-card-es.db to write, in a directory that exists")
    main(parser.parse_args().destination.resolve())
