package dop

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v2"
)

func TestCacheKeyIgnoresRequestToken(t *testing.T) {
	app := fiber.New()
	app.Get("/*", func(c *fiber.Ctx) error { return c.SendString(cacheKey(c)) })
	for _, tc := range []struct{ url, want string }{
		{"/dictionary?section=dop&q=dukkha&_rt=abc", "/dictionary?section=dop"},
		{"/dev/php/searchLoader.php?q=dukkha&_rt=abc", "/dev/php/searchLoader.php?q=dukkha"},
		{"/main/plugins/dev/file.js?_rt=abc", "/main/plugins/dev/file.js"},
	} {
		res, err := app.Test(httptest.NewRequest(http.MethodGet, tc.url, nil))
		if err != nil {
			t.Fatal(err)
		}
		body := make([]byte, 256)
		n, _ := res.Body.Read(body)
		res.Body.Close()
		if got := string(body[:n]); got != tc.want {
			t.Errorf("%s: cacheKey %q, want %q", tc.url, got, tc.want)
		}
	}
}
