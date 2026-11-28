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
# Run by server/tipitaka-dpd-update.timer once a week (a DPD release comes about once a month:
# most weeks it only asks GitHub and stops). It needs bash, curl, tar with xz, python3 and flock.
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
    ASSET="$(python3 -I -c 'import json, sys
for a in json.load(sys.stdin).get("assets", []):
    if a["name"] == "dpd.db.tar.xz":
        print(a["browser_download_url"])' <<<"$JSON")"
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
    [[ -n "$ASSET" ]] || die "release $LATEST has no dpd.db.tar.xz"
    (( $(free_mb "$WORK_PARENT") >= NEED_WORK_MB )) || die "less than $NEED_WORK_MB MB free in $WORK_PARENT"
    WORK="$(mktemp -d "$WORK_PARENT/tipitaka-dpd.XXXXXX")"
    log "downloading $ASSET"
    curl -fL --retry 3 --retry-delay 10 -o "$WORK/dpd.db.tar.xz" "$ASSET"
    tar -xJf "$WORK/dpd.db.tar.xz" -C "$WORK"
    rm -f "$WORK/dpd.db.tar.xz"
    SOURCE="$(find "$WORK" -name dpd.db -type f | head -n1)"
    [[ -n "$SOURCE" ]] || die "the archive has no dpd.db"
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
