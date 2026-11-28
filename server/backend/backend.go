// Package backend keeps the read-only connections to the server's SQLite files (server-data/),
// one per file. A file replaced while the server runs (tools/dpd/update.sh renames a new DPD
// extraction into place each month) is opened again: at most every checkEvery each connection
// looks whether its file is still the one it opened, and when it is another file the queries go
// to a new connection; the old one is closed once the queries already on it have had time to end.
package backend

import (
	"net/url"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/jmoiron/sqlx"
	_ "github.com/mattn/go-sqlite3"
)

const (
	checkEvery = 10 * time.Second // how often a connection looks whether its file was replaced
	closeAfter = time.Minute      // how long a replaced connection stays open for the queries on it
)

type conn struct {
	db      *sqlx.DB
	file    os.FileInfo // the file it opened; nil if there was none then
	checked time.Time
}

var (
	conns   = make(map[string]*conn)
	mutex   sync.Mutex
	dataDir string
)

func Init(dir string) {
	dataDir = dir
}

func getDBPath(dbName string) string {
	return filepath.Join(dataDir, dbName)
}

// readOnly: the address that opens the file read-only, as an SQLite URI (file:///path?mode=ro,
// with the characters a URI cannot carry escaped). Without the file: prefix go-sqlite3 hands
// SQLite the bare path, which ignores mode=ro, opens the file for writing and creates it when it
// is missing.
func readOnly(path string) string {
	if abs, err := filepath.Abs(path); err == nil {
		path = abs
	}
	return (&url.URL{Scheme: "file", Path: filepath.ToSlash(path), RawQuery: "mode=ro"}).String()
}

// same: whether the file is the one opened (the same file, not changed since)
func same(a, b os.FileInfo) bool {
	return a != nil && b != nil && os.SameFile(a, b) && a.ModTime().Equal(b.ModTime()) && a.Size() == b.Size()
}

// GetDB gives the connection to server-data/<dbName>. A missing file gives a connection all the
// same, whose queries fail (as sql.Open does not look at the file); once the file is there it is
// opened.
func GetDB(dbName string) (*sqlx.DB, error) {
	mutex.Lock()
	defer mutex.Unlock()

	now := time.Now()
	c := conns[dbName]
	if c != nil && now.Sub(c.checked) < checkEvery {
		return c.db, nil
	}
	dbPath := getDBPath(dbName)
	file, _ := os.Stat(dbPath)
	if c != nil {
		c.checked = now
		// unchanged, or gone (the connection keeps reading the file it has open)
		if same(file, c.file) || (file == nil && c.file != nil) {
			return c.db, nil
		}
	}
	db, err := sqlx.Open("sqlite3", readOnly(dbPath))
	if err != nil {
		return nil, err
	}
	if c != nil {
		old := c.db
		time.AfterFunc(closeAfter, func() { old.Close() })
	}
	conns[dbName] = &conn{db: db, file: file, checked: now}
	return db, nil
}
