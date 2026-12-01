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
