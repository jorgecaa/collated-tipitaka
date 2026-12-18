package main

import (
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"unicode/utf8"

	"github.com/fatih/color"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/compress"
	"github.com/gofiber/fiber/v2/middleware/helmet"
	"github.com/gofiber/fiber/v2/middleware/logger"
	fiberrecover "github.com/gofiber/fiber/v2/middleware/recover"
	"github.com/pnfo/tipitaka-go/server/backend"
	"github.com/pnfo/tipitaka-go/server/cpd"
	"github.com/pnfo/tipitaka-go/server/dop"
	"github.com/pnfo/tipitaka-go/server/dpd"
	"github.com/pnfo/tipitaka-go/server/editionscans"
	"github.com/pnfo/tipitaka-go/server/mw"
	"github.com/pnfo/tipitaka-go/server/palimyanmar"
	"github.com/pnfo/tipitaka-go/server/precompressed"
	"github.com/pnfo/tipitaka-go/server/relaycancel"
	"github.com/pnfo/tipitaka-go/server/report"
	"github.com/pnfo/tipitaka-go/server/scans"
	"github.com/pnfo/tipitaka-go/server/search"
)

var (
	APPNAME    = "Tipitaka.app CST v2.0"
	rootPath   = ""
	host       = ""
	dpdURL     = ""
	dpdEsURL   = ""
	dopURL     = ""
	dopCacheMB = 0
	cpdURL     = ""
	cpdCacheMB = 0
	bjtCacheMB = 0
	dpdCacheMB = 0
	exePath    = ""
	PORT       = ":8402"
	URL        = "http://localhost" + PORT
)

func getPathToFile(file string) string {
	return filepath.Join(exePath, rootPath, file)
}

func main() {
	printBox()

	flag.StringVar(&rootPath, "root-path", "", "Where dist and dbs are located relative to the binary location.")
	flag.StringVar(&host, "host", "", "Address to listen on, e.g. 127.0.0.1; empty listens on all interfaces.")
	flag.StringVar(&dpdURL, "dpd-url", "https://dpdict.net", "Digital Pāḷi Dictionary server that the dictionary panel queries.")
	flag.StringVar(&dpdEsURL, "dpd-es-url", os.Getenv("DPD_ES_URL"), "Local dpd-db-es webapp queried by the Spanish dictionary panel.")
	flag.StringVar(&dopURL, "dop-url", "http://dop.localhost"+PORT, "Address, with a host name of its own, at which this server relays gandhari.org for the DoP tab of the dictionary panel; empty turns the tab off.")
	flag.IntVar(&dopCacheMB, "dop-cache-mb", dop.DefaultDiskBytes>>20, "Megabytes the cache of the DoP relay may take on disk (server-data/cache/dop); the least recently used answers go first.")
	flag.StringVar(&cpdURL, "cpd-url", "http://cpd.localhost"+PORT, "Address, with an origin of its own (a host name, or a port of the reader's host), at which this server relays cpd.uni-koeln.de for the CPD tab of the dictionary panel; empty turns the tab off.")
	flag.IntVar(&cpdCacheMB, "cpd-cache-mb", cpd.DefaultDiskBytes>>20, "Megabytes the cache of the CPD relay may take on disk (server-data/cache/cpd); the least recently used answers go first.")
	flag.IntVar(&bjtCacheMB, "bjt-cache-mb", editionscans.DefaultDiskBytes>>20, "Megabytes the cache of the BJT scans relayed from pitaka.lk may take on disk (server-data/cache/bjt); the least recently used pages go first.")
	flag.IntVar(&dpdCacheMB, "dpd-cache-mb", dpd.DefaultDiskBytes>>20, "Megabytes the cache of the answers relayed from DPD may take on disk (server-data/cache/dpd); the least recently used answers go first.")
	flag.Parse()

	exeFile, _ := os.Executable()
	exePath = filepath.Dir(exeFile)
	color.White("Flags root-path=%s, host=%s, dpd-url=%s, dop-url=%s, exePath: %s", rootPath, host, dpdURL, dopURL, exePath)

	// Initialize backend (DB connections, etc.)
	backend.Init(getPathToFile("server-data"))

	app := fiber.New(fiber.Config{
		AppName:               APPNAME,
		DisableStartupMessage: true,
		// Behind a front proxy on this machine (server/nginx/tipitaka.conf, for HTTP/2 and TLS)
		// the reader's address comes in X-Real-IP; it is believed only from that proxy, so that
		// the limit on reports (server/report) counts each reader. Without the header, or from
		// any other address, it is the address of the connection.
		ProxyHeader:             "X-Real-IP",
		EnableTrustedProxyCheck: true,
		TrustedProxies:          []string{"127.0.0.1", "::1"},
		EnableIPValidation:      true,
		// CaseSensitive: true,
		// StrictRouting: true,
		// ServerHeader:  "Fiber",
		// BodyLimit:     10 * 1024 * 1024,
	})

	// Middleware
	app.Use(fiberrecover.New()) // Panic recovery
	// DoP tab of the dictionary panel: gandhari.org relayed on a host name of its own (-dop-url),
	// before the security headers, which would forbid showing it in a frame
	if err := dop.Init(dopURL, getPathToFile(filepath.Join("server-data", "cache", "dop")), int64(dopCacheMB)<<20); err != nil {
		color.Yellow("DoP relay (%s): %s", dopURL, err)
	}
	app.Use(dop.Relay)
	// CPD tab: cpd.uni-koeln.de relayed the same way, on an origin of its own (-cpd-url), slowly
	if err := cpd.Init(cpdURL, getPathToFile(filepath.Join("server-data", "cache", "cpd")), int64(cpdCacheMB)<<20); err != nil {
		color.Yellow("CPD relay (%s): %s", cpdURL, err)
	}
	app.Use(cpd.Relay)
	// Security headers. The reader is not cross-origin isolated (it needs no SharedArrayBuffer), and
	// require-corp would block the DoP tab's frame, which comes from another origin (-dop-url)
	app.Use(helmet.New(helmet.Config{CrossOriginEmbedderPolicy: "unsafe-none"}))
	// One line per request, without the reader's address: time, status, latency, method and path
	// (without its query). The address is used only in memory, for the limit on reports.
	app.Use(logger.New(logger.Config{Format: "${time} | ${status} | ${latency} | ${method} | ${path} | ${error}\n"}))
	// The answers made on each request (the DPD panel, the translations, the dictionaries) at the
	// default level: brotli 4 and gzip 6. The fastest level (brotli 0) sent a DPD answer of 1.9 MB
	// as 135 kB instead of 37 kB, for about the same time (10 ms); the best one (brotli 11) takes
	// 0.6 s on it and 2.5 s on the largest translation. Also the static files of dist that have
	// no brotli copy (server/precompressed answers those that have one, already compressed).
	app.Use(compress.New(compress.Config{
		Level: compress.LevelDefault,
	}))

	// An explicit cancellation token from the dictionary panel cancels the wait on a relay request
	// (Fiber's request context is not cancelled when the browser disconnects)
	app.Post(relaycancel.Path, relaycancel.HandleCancel)

	// API Endpoints
	// full-text search: words, wildcards and regular expressions over the search index
	// (server-data/db/search.db, built by tools/search-index/build.mjs; docs/search/DESIGN.md)
	search.Init()
	app.Post("/search", search.Handle)

	// Scans of the Myanmar Sixth Council edition, linked to the VRI M page marks
	scansPath := getPathToFile("scans")
	if err := scans.Init(scansPath); err != nil {
		color.Yellow("Scans not available (%s): %s", scansPath, err)
	}
	// the commentaries' scans (tools/commentary-scans/build.py): their own index and folders, served
	// under /scans/ too (a file the first directory does not have is looked for in the second)
	commentaryScansPath := getPathToFile(filepath.Join("server-data", "commentary-scans"))
	if err := scans.AddIndex(commentaryScansPath); err != nil {
		color.Yellow("Scans of the commentaries not available (%s): %s", commentaryScansPath, err)
	}
	app.Get("/scan-ref", scans.HandleScanRef)
	app.Static("/scans", scansPath, fiber.Static{MaxAge: 86400})
	app.Static("/scans", commentaryScansPath, fiber.Static{MaxAge: 86400})

	// Scans of the national editions, shown by the apparatus popup next to their readings
	editionScansPath := getPathToFile(filepath.Join("server-data", "edition-scans"))
	if err := editionscans.Init(editionScansPath); err != nil {
		color.Yellow("Scans of the national editions not available (%s): %s", editionScansPath, err)
	}
	if err := editionscans.UseCacheDir(getPathToFile(filepath.Join("server-data", "cache", "bjt")), int64(bjtCacheMB)<<20); err != nil {
		color.Yellow("BJT scans kept only in memory: %s", err)
	}
	if err := editionscans.RegisterPTS(app, editionScansPath); err != nil {
		color.Yellow("PTS media not available: %s", err)
	}
	app.Static("/edition-scans/se", editionscans.SeDir(editionScansPath), fiber.Static{MaxAge: 604800})
	app.Static("/edition-scans/ke", editionscans.KeDir(editionScansPath), fiber.Static{MaxAge: 604800})
	for _, edition := range []string{"se", "ke", "bjt", "ms"} {
		app.Static("/edition-scans/text/"+edition, filepath.Join(editionScansPath, "text", edition), fiber.Static{MaxAge: 3600})
	}

	// The translation under each paragraph: E-Piṭaka's, matched to the reader's lines by
	// tools/translations/build.py (server-data/translations/<language>/<fileId>.json, not committed)
	app.Static("/translations", getPathToFile(filepath.Join("server-data", "translations")), fiber.Static{MaxAge: 86400})
	app.Get("/edition-scans/bjt/:file/:page", editionscans.HandleBjt)

	// Dictionary panel: entries of the Digital Pāḷi Dictionary, relayed
	dpd.Init(dpdURL, dpdEsURL)
	if err := dpd.UseCacheDir(getPathToFile(filepath.Join("server-data", "cache", "dpd")), int64(dpdCacheMB)<<20); err != nil {
		color.Yellow("DPD answers kept only in memory: %s", err)
	}
	app.Get("/dpd/search_json", dpd.HandleSearch)
	// grammar card of a word form, from the local extraction of DPD (tools/dpd/build.py)
	app.Get("/dpd/card", dpd.HandleCard)
	// the cards of several forms at once: the words around the one the mouse rests on
	app.Post("/dpd/cards", dpd.HandleCards)
	// the DPD tab of the dictionary panel, from the local extraction of DPD (tools/dpd/build.py);
	// without it the reader asks /dpd/search_json (dpdict.net)
	app.Get("/dpd/entry", dpd.HandleEntry)
	app.Get("/dpd/version", dpd.HandleVersion)
	app.Get("/dpd/part", dpd.HandlePart)
	// MW tab of the dictionary panel: Monier-Williams, from its local database (tools/mw/build.py)
	app.Get("/mw/entries", mw.HandleEntries)
	// the Pāḷi–Myanmar tabs of the dictionary panel, from their local database (tools/pali-myanmar/build.mjs)
	app.Get("/pali-myanmar/lookup", palimyanmar.HandleLookup)
	// the Pāḷi–Thai tab, from its local database (tools/pali-thai/build.mjs)
	app.Get("/pali-thai/lookup", palimyanmar.HandleThaiLookup)
	// DoP tab of the dictionary panel: where its frame opens (the relay above)
	app.Get("/dop/config", dop.HandleConfig)
	app.Get("/cpd/config", cpd.HandleConfig)

	// problems reported by the readers from the popups: kept here only
	reportsPath := getPathToFile(filepath.Join("server-data", "db", "reports.db"))
	if err := report.Init(reportsPath); err != nil {
		color.Yellow("Reports not available (%s): %s", reportsPath, err)
	}
	app.Get("/report/challenge", report.Challenge)
	app.Post("/report", report.Handle)

	// Serve static files with Production settings
	distPath := getPathToFile("dist")
	// index.html and embed.html name the hashed bundles of the current build: always revalidate them,
	// so that a deploy is picked up at once. The bundles in /assets/ carry a hash of their
	// content in their name, so they never change: kept for a year without revalidation
	cacheControl := func(p string) string {
		if p == "/" || p == "/index.html" || p == "/embed.html" || strings.HasPrefix(p, "/apparatus/") {
			return "no-cache"
		} else if strings.HasPrefix(p, "/assets/") {
			return "public, max-age=31536000, immutable"
		}
		// texts, tree, images: fresh for an hour; for a day after that the browser shows
		// its copy at once and asks for a newer one meanwhile, instead of waiting for the answer
		return "public, max-age=3600, stale-while-revalidate=86400"
	}
	// Compress off: fasthttp's own compression of static files writes a copy (*.fiber.gz) next
	// to each file the first time it is asked for, and where dist/ is read-only (the systemd unit:
	// ProtectSystem=strict) it answered 404 to every file without a brotli copy (2026-12-05).
	// Those files are compressed by the compress middleware above, in memory, and by nginx.
	staticConfig := fiber.Static{
		Compress:  false,
		ByteRange: true,
		Browse:    false,
		MaxAge:    3600, // Cache for 1 hour (adjust as needed for prod)
		ModifyResponse: func(c *fiber.Ctx) error {
			if c.Response().StatusCode() == fiber.StatusOK || c.Path() == "/" || c.Path() == "/index.html" {
				c.Set(fiber.HeaderCacheControl, cacheControl(c.Path()))
			}
			return nil
		},
	}

	// the brotli copies made by the build (dist/<file>.br) to the browsers that accept brotli;
	// the others, and the files without a copy, get the static files below
	app.Use(precompressed.Handler(distPath, cacheControl))
	app.Static("/", distPath, staticConfig)
	// No catch-all: the app has no client-side routes (direct links are /?a=...),
	// so unknown paths answer 404 instead of index.html.

	// Start Server with Graceful Shutdown
	go func() {
		if err := app.Listen(host + PORT); err != nil {
			log.Panic(err)
		}
	}()

	// Wait for interrupt signal to gracefully shutdown the server with
	// a timeout of 5 seconds.
	c := make(chan os.Signal, 1)
	signal.Notify(c, os.Interrupt, syscall.SIGTERM)
	<-c // Block until signal

	color.White("Gracefully shutting down...")
	_ = app.Shutdown()

	color.White("Running cleanup tasks...")
	// Your cleanup tasks go here
	// db.Close()
	color.White("Server successfuly shutdown.")
}

func printBox() {
	gray := color.New(color.FgHiBlack)
	lines := []struct {
		Text  string
		Color *color.Color // Store the Color object directly
	}{
		{APPNAME, color.New(color.FgCyan, color.Bold)},
		{"┈┈┈┈┈┈┈┈┈┈┈┈", gray},
		{URL, color.New(color.FgYellow)},
		{"Open the above URL in your browser to see the App.", color.New(color.FgHiGreen)},
		{"┄┄┄┄┄┄┄┄┄┈┈┈", gray},
		{"Suggestions and Errors - path.nirvana@gmail.com", gray},
		{"┄┄┄┄┄┄┄┄┄┈┈┈", gray},
		{"You can check if there is a newer version at", gray},
		{"https://github.com/pnfo/tipitaka.app/releases", gray},
	}
	width := 60
	boxColor := gray

	// Print top border
	boxColor.Println("┏" + strings.Repeat("━", width) + "┓")

	for i := 0; i < len(lines); i++ {
		textLen := utf8.RuneCountInString(lines[i].Text)
		padding := (width - textLen) / 2 // Calculate padding for centering
		boxColor.Print("┃")
		fmt.Print(strings.Repeat(" ", padding))
		lines[i].Color.Print(lines[i].Text)
		fmt.Print(strings.Repeat(" ", width-padding-textLen))
		boxColor.Println("┃")
	}

	// Print bottom border
	boxColor.Println("┗" + strings.Repeat("━", width) + "┛")
}
