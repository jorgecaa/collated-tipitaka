package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/cpd"
	"github.com/pnfo/tipitaka-go/server/dop"
)

func TestDictionaryRoutingUsesHost(t *testing.T) {
	for _, relay := range []struct {
		name string
		host string
		init func(string, string, int64) error
		run  fiber.Handler
	}{
		{"DoP", "reader.example:8443", dop.Init, dop.Relay},
		{"CPD", "reader.example:8444", cpd.Init, cpd.Relay},
	} {
		t.Run(relay.name, func(t *testing.T) {
			if err := relay.init("https://"+relay.host, t.TempDir(), 1<<20); err != nil {
				t.Fatal(err)
			}
			app := fiber.New()
			app.Use(relay.run)
			for _, check := range []struct {
				host, forwarded string
				status          int
			}{
				{relay.host, "reader.example", http.StatusOK},
				{"reader.example", relay.host, http.StatusNotFound},
			} {
				req := httptest.NewRequest(http.MethodGet, "/_embed/embed.css", nil)
				req.Host = check.host
				req.Header.Set("X-Forwarded-Host", check.forwarded)
				resp, err := app.Test(req)
				if err != nil {
					t.Fatal(err)
				}
				resp.Body.Close()
				if resp.StatusCode != check.status {
					t.Errorf("Host %q: got HTTP %d, want %d", check.host, resp.StatusCode, check.status)
				}
			}
		})
	}
}

// The relays pass on only the paths their dictionary uses: what scanners try is refused here.
func TestDictionaryRelaysAllowOnlyTheirPaths(t *testing.T) {
	for _, relay := range []struct {
		name     string
		allowed  func(string) bool
		yes, not []string
	}{
		{"DoP", dop.Allowed,
			[]string{"/dictionary", "/main/plugins/dev/js/dictionary.js", "//main/plugins/dev/css/common.css.php",
				"/dev/php/searchLoader.php", "/dev/php/lemmaLoader.php", "/dev/resources/dop_refs.html"},
			[]string{"/", "/blog/wp-login.php", "/.env", "/.git/config", "/remote/login", "/dev/php/userLoader.php",
				"/dev/php/imageUploader.php", "/main/plugins/dev/../../../.env", "/dev/php/../../.env", "/dictionary/x"}},
		{"CPD", cpd.Allowed,
			[]string{"/", "/search", "/query", "/css/pali.css", "/css/webfonts/GenBkBasR.woff2", "/js/search.js",
				"/images/cceh-32x32.png", "/bower_components/jquery/dist/jquery.js", "/intro/how_to_use"},
			[]string{"/.well-known/security.txt", "/robots.txt", "/wp-admin/install.php", "/.env", "/index.php",
				"/remote/login", "/css/../.env", "/search/x"}},
	} {
		for _, p := range relay.yes {
			if !relay.allowed(p) {
				t.Errorf("%s: %s refused, should be relayed", relay.name, p)
			}
		}
		for _, p := range relay.not {
			if relay.allowed(p) {
				t.Errorf("%s: %s relayed, should be refused", relay.name, p)
			}
		}
	}
}
