#!/usr/bin/env bash
# Keep the reader's two extractions of the Digital Pāḷi Dictionary (server-data/db/dpd-card.db
# for the grammar card, dpd-panel.db for the dictionary panel) on the latest DPD release.
#
# It reads the release installed (the info table of dpd-panel.db) and asks GitHub for the latest
# one (github.com/digitalpalidictionary/dpd-db/releases); only when that one is newer does it
# download it (dpd.db.tar.xz, about 2.3 GB unpacked), build both extractions from it
# (tools/dpd/build.py, which checks them), keep the ones in use as <name>.prev and put the new ones
# in their place. The running server opens the new files by itself within 10 s (server/backend);
# the script then asks it for a word and, if the answer does not come from the new release, puts
# the .prev files back. The download is deleted at the end.
#
# The archive is taken only from this repository's release of the tag, over HTTPS, and installed
# only when it hashes to the SHA-256 GitHub publishes for it (DPD does not sign its releases); only
# its dpd.db is unpacked, as a regular file of at most MAX_DB_MB.
#
# Run by server/tipitaka-dpd-update.timer once a week (a DPD release comes about once a month:
# most weeks it only asks GitHub and stops). It needs bash, curl, sha256sum, python3 and flock.
#
# Usage: tools/dpd/update.sh [--check | --dry-run] [--force] [--from PATH/TO/dpd.db] [--no-server]
#   --check      say which release is installed and which is published; change nothing
#   --dry-run    build and check the new extractions, then delete them; change nothing
#   --force      install even when the release is not newer
#   --from FILE  build from this dpd.db instead of downloading the latest release
#   --no-server  do not ask the running server for the new release once installed
# Settings, from the environment:
#   TIPITAKA_DIR     the install: its server-data/db is where the extractions go
#                    (default: two levels above this script, the repository)
#   DPD_WORK_DIR     where the release is downloaded and unpacked (default /var/tmp; needs ~4 GB)
#   DPD_SERVER_URL   the running server (default http://127.0.0.1:8402)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TIPITAKA_DIR="${TIPITAKA_DIR:-$(cd "$HERE/../.." && pwd)}"
DB_DIR="$TIPITAKA_DIR/server-data/db"
BUILD="$HERE/build.py"
REPO="digitalpalidictionary/dpd-db"
ASSET_NAME="dpd.db.tar.xz"
MAX_ASSET_MB=1024      # the archive is about 170 MB; a larger one is refused before it is downloaded
MAX_DB_MB=8192         # the database unpacked is about 2.3 GB; a larger one is refused while unpacking
API_URL="${DPD_API_URL:-https://api.github.com/repos/$REPO/releases/latest}"
SERVER_URL="${DPD_SERVER_URL:-http://127.0.0.1:8402}"
WORK_PARENT="${DPD_WORK_DIR:-/var/tmp}"
NEED_WORK_MB=4500   # the archive and the database unpacked
NEED_DB_MB=1100     # two new extractions beside the two in use and their .prev copies
FILES=(dpd-card.db dpd-panel.db)

MODE=update FORCE=no FROM="" SERVER=yes
while (($#)); do
    case "$1" in
        --check) MODE=check ;;
        --dry-run) MODE=dry-run ;;
        --force) FORCE=yes ;;
        --from) FROM="${2:?--from needs a path}"; shift ;;
        --no-server) SERVER=no ;;
        -h|--help) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
        *) echo "unknown option: $1" >&2; exit 2 ;;
    esac
    shift
done

log() { echo "[dpd-update] $*"; }
die() { echo "[dpd-update] ERROR: $*" >&2; exit 1; }

# one run at a time
exec 9>"$DB_DIR/.dpd-update.lock"
flock -n 9 || die "another update is running"

# unpack_db ARCHIVE DIR: unpack only the database (one regular file named dpd.db) of a release
# archive into DIR/dpd.db, in one pass, refusing links, other paths and a database over MAX_DB_MB
unpack_db() {
    python3 -I - "$1" "$2/dpd.db" "$MAX_DB_MB" <<'EOF'
import os, shutil, sys, tarfile
archive, out, max_mb = sys.argv[1], sys.argv[2], int(sys.argv[3])
found = False
with tarfile.open(archive, "r|xz") as tar:
    for m in tar:
        if os.path.basename(m.name) != "dpd.db":
            continue
        if found or not m.isreg():
            sys.exit(f"the archive has more than one dpd.db, or one that is not a regular file ({m.name})")
        if m.size > max_mb << 20:
            sys.exit(f"dpd.db is {m.size >> 20} MB, more than {max_mb} MB")
        with tar.extractfile(m) as src, open(out, "xb") as dst:
            shutil.copyfileobj(src, dst, 1 << 20)
        found = True
if not found:
    sys.exit("the archive has no dpd.db")
EOF
}

# the DPD release of a database: its db_info (dpd.db) or info (an extraction) table
release_of() {
    python3 -I - "$1" <<'EOF' 2>/dev/null || true
import sqlite3, sys
db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
for table in ("info", "db_info"):
    try:
        row = db.execute(f"SELECT value FROM {table} WHERE key = 'dpd_release_version'").fetchone()
    except sqlite3.Error:
        continue
    if row:
        print(row[0])
        break
EOF
}

# whether release $1 is newer than $2 (v0.4.20261026 against v0.4.20260926)
newer() { [[ "$1" != "$2" && "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n1)" == "$1" ]]; }

free_mb() { df -Pm "$1" | awk 'NR == 2 { print $4 }'; }

INSTALLED="$(release_of "$DB_DIR/dpd-panel.db")"
log "installed: ${INSTALLED:-(none)}"

WORK=""
cleanup() { [[ -n "$WORK" ]] && rm -rf "$WORK"; for f in "${FILES[@]}"; do rm -f "$DB_DIR/$f.tmp" "$DB_DIR/$f.tmp-journal"; done; }
trap cleanup EXIT

if [[ -n "$FROM" ]]; then
    [[ -f "$FROM" ]] || die "no such file: $FROM"
    SOURCE="$FROM"
    LATEST="$(release_of "$FROM")"
    log "from $FROM: ${LATEST:-(no release)}"
else
    JSON=""
    for attempt in 1 2 3 4 5; do
        JSON="$(curl -fsSL --retry 2 --retry-delay 3 -H 'Accept: application/vnd.github+json' "$API_URL")" && break
        log "GitHub did not answer (attempt $attempt of 5)"
        sleep 10
    done
    [[ -n "$JSON" ]] || die "GitHub could not be reached"
    LATEST="$(python3 -I -c 'import json, sys; print(json.load(sys.stdin)["tag_name"])' <<<"$JSON")"
    # the archive's address, its size and the SHA-256 that GitHub computed when it was uploaded
    read -r ASSET ASSET_SIZE ASSET_SHA256 < <(python3 -I -c 'import json, sys
for a in json.load(sys.stdin).get("assets", []):
    if a["name"] == sys.argv[1]:
        d = a.get("digest") or ""
        print(a["browser_download_url"], a["size"], d[len("sha256:"):] if d.startswith("sha256:") else "-")' "$ASSET_NAME" <<<"$JSON") || true
    log "published: $LATEST"
fi
[[ -n "$LATEST" ]] || die "the release is not known"

if [[ "$MODE" == check ]]; then
    if [[ -z "$INSTALLED" ]] || newer "$LATEST" "$INSTALLED"; then log "a newer release is published"; else log "up to date"; fi
    exit 0
fi
if [[ "$FORCE" == no && -n "$INSTALLED" ]] && ! newer "$LATEST" "$INSTALLED"; then
    log "up to date: nothing to do"
    exit 0
fi

(( $(free_mb "$DB_DIR") >= NEED_DB_MB )) || die "less than $NEED_DB_MB MB free in $DB_DIR"
if [[ -z "$FROM" ]]; then
    [[ -n "${ASSET:-}" ]] || die "release $LATEST has no $ASSET_NAME"
    # Integrity: the archive must come from this repository's release of that tag, over HTTPS only,
    # within its size, and hash to the SHA-256 GitHub gives for it; without that hash nothing is
    # installed. DPD does not sign its releases: this proves the file is the one published there,
    # not who published it.
    [[ "$LATEST" =~ ^v[0-9]+(\.[0-9]+)+$ ]] || die "unexpected release tag: $LATEST"
    [[ "$ASSET" == "https://github.com/$REPO/releases/download/$LATEST/$ASSET_NAME" ]] || die "unexpected address for the archive: $ASSET"
    [[ "$ASSET_SHA256" =~ ^[0-9a-f]{64}$ ]] || die "GitHub gives no SHA-256 for $ASSET_NAME of $LATEST: not installed"
    [[ "$ASSET_SIZE" =~ ^[0-9]+$ ]] && (( ASSET_SIZE <= MAX_ASSET_MB << 20 )) || die "$ASSET_NAME is $ASSET_SIZE bytes, over $MAX_ASSET_MB MB"
    (( $(free_mb "$WORK_PARENT") >= NEED_WORK_MB )) || die "less than $NEED_WORK_MB MB free in $WORK_PARENT"
    WORK="$(mktemp -d "$WORK_PARENT/tipitaka-dpd.XXXXXX")"
    log "downloading $ASSET"
    curl -fL --proto =https --proto-redir =https --max-filesize "$ASSET_SIZE" --retry 3 --retry-delay 10 \
        -o "$WORK/$ASSET_NAME" -- "$ASSET"
    GOT_SHA256="$(sha256sum "$WORK/$ASSET_NAME" | cut -d' ' -f1)"
    [[ "$GOT_SHA256" == "$ASSET_SHA256" ]] || die "the archive downloaded hashes to $GOT_SHA256, not $ASSET_SHA256 as GitHub says: not installed"
    log "SHA-256 checked: $GOT_SHA256"
    unpack_db "$WORK/$ASSET_NAME" "$WORK" || die "the archive was refused"
    rm -f "$WORK/$ASSET_NAME"
    SOURCE="$WORK/dpd.db"
    GOT="$(release_of "$SOURCE")"
    [[ "$GOT" == "$LATEST" ]] || die "the database downloaded says ${GOT:-nothing}, not $LATEST"
fi

log "building the extractions of $LATEST"
python3 -I "$BUILD" "$SOURCE" "$DB_DIR" --no-install || die "the new extractions did not pass their checks; nothing changed"

if [[ "$MODE" == dry-run ]]; then
    log "dry run: the new extractions passed their checks; nothing changed"
    exit 0
fi

# the files in use kept as .prev, the new ones in their place (a rename each: a reader never
# meets a half-written file)
for f in "${FILES[@]}"; do
    [[ -f "$DB_DIR/$f" ]] && ln -f "$DB_DIR/$f" "$DB_DIR/$f.prev"
    mv -f "$DB_DIR/$f.tmp" "$DB_DIR/$f"
done
log "installed $LATEST"

rollback() {
    for f in "${FILES[@]}"; do
        [[ -f "$DB_DIR/$f.prev" ]] && mv -f "$DB_DIR/$f.prev" "$DB_DIR/$f"
    done
    die "$1: the previous extractions are back in place"
}

# the running server: the new release within 10 s (it looks at its files that often)
if [[ "$SERVER" == yes ]]; then
    if [[ "$(curl -sS -o /dev/null -w '%{http_code}' "$SERVER_URL/dpd/entry?q=dhammo" 2>/dev/null || true)" == 000 ]]; then
        log "the server at $SERVER_URL did not answer: it will open the new files when it starts"
    else
        ok=no
        for _ in $(seq 1 15); do
            entry="$(curl -fsS -H 'Cache-Control: no-cache' "$SERVER_URL/dpd/entry?q=dhammo" | python3 -I -c 'import json, sys; d = json.load(sys.stdin); print(d["version"], len(d["entries"]))' || true)"
            card="$(curl -fsS -H 'Content-Type: application/json' --data '{"forms":["dhammo"]}' "$SERVER_URL/dpd/cards" | python3 -I -c 'import json, sys; d = json.load(sys.stdin); print(d["version"], len(d["cards"]["dhammo"]))' || true)"
            if [[ "$entry" == "$LATEST "[1-9]* && "$card" == "$LATEST "[1-9]* ]]; then ok=yes; break; fi
            sleep 2
        done
        [[ "$ok" == yes ]] || rollback "the server does not answer from $LATEST (panel: ${entry:-nothing}, card: ${card:-nothing})"
        log "the server answers from $LATEST"
    fi
fi
