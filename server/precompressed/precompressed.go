// Package precompressed sends the brotli copies of the reader's files made when it was built
// (dist/<file>.br, tools/precompress/precompress.mjs) to the browsers that accept brotli, as
// nginx's brotli_static or Caddy's precompressed do. They are made at the highest quality, which
// is too slow for each request: the largest text, 2.4 MB, goes as 284 kB instead of 416 kB in gzip.
// A request it does not answer (no brotli, no .br file, an older .br, a range) goes on to the
// static files, which send gzip as before.
package precompressed

import (
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
)

// Handler answers from root; cacheControl gives the Cache-Control of a path, as the static files
// have it.
func Handler(root string, cacheControl func(path string) string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		if (c.Method() != fiber.MethodGet && c.Method() != fiber.MethodHead) || c.Get(fiber.HeaderRange) != "" ||
			!acceptsBrotli(c.Get(fiber.HeaderAcceptEncoding)) {
			return c.Next()
		}
		p := path.Clean("/" + c.Path()) // no way out of root
		if strings.HasSuffix(c.Path(), "/") {
			p = path.Join(p, "index.html")
		}
		if strings.HasSuffix(p, ".br") {
			return c.Next()
		}
		file := filepath.Join(root, filepath.FromSlash(p))
		info, err := os.Stat(file)
		if err != nil || !info.Mode().IsRegular() {
			return c.Next()
		}
		brInfo, err := os.Stat(file + ".br")
		if err != nil || !brInfo.Mode().IsRegular() || brInfo.ModTime().Before(info.ModTime()) {
			return c.Next() // none, or made before the file changed
		}

		contentType := mime.TypeByExtension(path.Ext(p))
		if contentType == "" {
			contentType = fiber.MIMEOctetStream
		}
		modified := info.ModTime().UTC().Truncate(time.Second)
		c.Set(fiber.HeaderVary, fiber.HeaderAcceptEncoding)
		c.Set(fiber.HeaderCacheControl, cacheControl(c.Path()))
		c.Set(fiber.HeaderLastModified, modified.Format(http.TimeFormat))
		if since, err := http.ParseTime(c.Get(fiber.HeaderIfModifiedSince)); err == nil && !modified.After(since) {
			return c.SendStatus(fiber.StatusNotModified)
		}
		c.Set(fiber.HeaderContentType, contentType)
		c.Set(fiber.HeaderContentEncoding, "br")
		if c.Method() == fiber.MethodHead {
			c.Response().Header.SetContentLength(int(brInfo.Size()))
			return nil
		}
		f, err := os.Open(file + ".br")
		if err != nil {
			return c.Next()
		}
		return c.SendStream(f, int(brInfo.Size())) // closed once sent
	}
}

// acceptsBrotli: whether an Accept-Encoding header lists br, with a weight other than 0
func acceptsBrotli(header string) bool {
	for _, part := range strings.Split(header, ",") {
		name, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		if !strings.EqualFold(strings.TrimSpace(name), "br") {
			continue
		}
		q := strings.ReplaceAll(strings.TrimSpace(params), " ", "")
		return q != "q=0" && q != "q=0.0" && q != "q=0.00" && q != "q=0.000"
	}
	return false
}
