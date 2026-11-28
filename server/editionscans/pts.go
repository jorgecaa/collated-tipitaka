package editionscans

import (
	_ "embed"
	"encoding/json"
	"path"
	"path/filepath"
	"slices"
	"strings"

	"github.com/gofiber/fiber/v2"
)

//go:embed pts-media.json
var ptsMediaJSON []byte

// RegisterPTS serves both PTS formats using the same volume policy as the reader and exporter.
func RegisterPTS(app *fiber.App, dir string) error {
	var media struct {
		BlockedScans []string
		BlockedText  []string
	}
	if err := json.Unmarshal(ptsMediaJSON, &media); err != nil {
		return err
	}
	registerPTSFormat(app, "/edition-scans/pts", PtsDir(dir), ".jpg", 604800, media.BlockedScans)
	registerPTSFormat(app, "/edition-scans/text/pts", filepath.Join(dir, "text", "pts"), ".txt", 3600, media.BlockedText)
	return nil
}

func registerPTSFormat(app *fiber.App, prefix, dir, extension string, maxAge int, blocked []string) {
	app.Static(prefix, dir, fiber.Static{MaxAge: maxAge, Next: func(c *fiber.Ctx) bool {
		// Check the normalized path used by Fiber's static file server.
		relative, ok := strings.CutPrefix(path.Clean(string(c.Context().Path())), prefix+"/")
		if !ok {
			return true
		}
		parts := strings.Split(relative, "/")
		return len(parts) != 3 || path.Ext(parts[2]) != extension || slices.Contains(blocked, parts[0]+":"+parts[1])
	}})
}
