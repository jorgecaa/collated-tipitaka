package dpd

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycache"
)

type dpdTransport func(*http.Request) (*http.Response, error)

func (transport dpdTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return transport(req)
}

func TestSearchSelectsSpanishUpstreamOnlyForSpanish(t *testing.T) {
	previousClient, previousAnswers := client, answers
	previousBase, previousSpanish := baseURL, spanishURL
	t.Cleanup(func() {
		client, answers = previousClient, previousAnswers
		Init(previousBase, previousSpanish)
	})

	Init("https://standard.test", "http://spanish.test:8080/")
	answers = relaycache.New(cacheBytes, cacheTTL)
	lookupCount := map[string]int{}
	client = &http.Client{Transport: dpdTransport(func(req *http.Request) (*http.Response, error) {
		if req.URL.Path != "/search_json" || req.URL.RawQuery != "q=dhamma" {
			t.Errorf("unexpected upstream request: %s", req.URL)
		}
		host := req.URL.Hostname()
		lookupCount[host]++
		return &http.Response{
			StatusCode: http.StatusOK,
			Header:     http.Header{"Content-Type": {"text/html"}},
			Body:       io.NopCloser(strings.NewReader(`{"dpd_html":"` + host + `"}`)),
		}, nil
	})}

	app := fiber.New()
	app.Get("/dpd/search_json", HandleSearch)
	for _, tc := range []struct{ query, host string }{
		{"q=dhamma", "standard.test"},
		{"q=dhamma&lang=es", "spanish.test"},
		{"q=dhamma&lang=th", "standard.test"},
		{"q=dhamma&lang=es", "spanish.test"},
	} {
		res, err := app.Test(httptest.NewRequest(http.MethodGet, "/dpd/search_json?"+tc.query, nil))
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(res.Body)
		res.Body.Close()
		if err != nil || res.StatusCode != http.StatusOK || !strings.Contains(string(body), tc.host) {
			t.Fatalf("%s returned %d %s (%v), want %s", tc.query, res.StatusCode, body, err, tc.host)
		}
		if got := res.Header.Get("Content-Type"); !strings.HasPrefix(got, "application/json") {
			t.Errorf("%s returned content type %q, want JSON", tc.query, got)
		}
	}
	if lookupCount["standard.test"] != 1 || lookupCount["spanish.test"] != 1 {
		t.Fatalf("unexpected upstream lookup counts: %v", lookupCount)
	}

	Init("https://standard.test", "")
	res, err := app.Test(httptest.NewRequest(http.MethodGet, "/dpd/search_json?q=dhamma&lang=es", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("unconfigured Spanish DPD returned %d, want 503", res.StatusCode)
	}
}
