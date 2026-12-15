package dpd

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycache"
	"github.com/pnfo/tipitaka-go/server/relaycancel"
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

func TestCancelRequestCancelsSlowSearch(t *testing.T) {
	previousClient, previousAnswers := client, answers
	previousBase, previousSpanish := baseURL, spanishURL
	previousGrace := cancelGrace
	t.Cleanup(func() {
		client, answers = previousClient, previousAnswers
		Init(previousBase, previousSpanish)
		cancelGrace = previousGrace
	})
	Init("https://standard.test", "")
	answers = relaycache.New(cacheBytes, cacheTTL)
	cancelGrace = 15 * time.Millisecond

	started := make(chan struct{})
	upstreamCtx := make(chan context.Context, 1)
	client = &http.Client{Transport: dpdTransport(func(req *http.Request) (*http.Response, error) {
		upstreamCtx <- req.Context()
		close(started)
		<-req.Context().Done()
		return nil, req.Context().Err()
	})}

	app := fiber.New()
	app.Get("/dpd/search_json", HandleSearch)
	app.Post(relaycancel.Path, relaycancel.HandleCancel)

	token := "token-cancel-test"
	req := httptest.NewRequest(http.MethodGet, "/dpd/search_json?q=slowword", nil)
	req.Header.Set(relaycancel.Header, token)
	done := make(chan *http.Response, 1)
	errCh := make(chan error, 1)
	go func() {
		res, err := app.Test(req, 5000)
		if err != nil {
			errCh <- err
			return
		}
		done <- res
	}()
	select {
	case <-started:
	case <-time.After(time.Second):
		t.Fatal("upstream request did not start")
	}
	upCtx := <-upstreamCtx
	cancelRes, err := app.Test(httptest.NewRequest(http.MethodPost, relaycancel.Path, strings.NewReader(token)))
	if err != nil {
		t.Fatal(err)
	}
	cancelRes.Body.Close()
	if cancelRes.StatusCode != http.StatusNoContent {
		t.Fatalf("cancel endpoint returned %d, want 204", cancelRes.StatusCode)
	}
	select {
	case err := <-errCh:
		t.Fatalf("search request failed: %v", err)
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("search handler did not return after its token was cancelled")
	}
	deadline := time.Now().Add(time.Second)
	for upCtx.Err() == nil && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if upCtx.Err() != context.Canceled {
		t.Fatalf("upstream context after cancellation: %v, want context.Canceled", upCtx.Err())
	}
	if got := answers.Get("https://standard.test/search_json?q=slowword"); got != nil {
		t.Fatalf("cancelled search was cached: %+v", got)
	}
}
