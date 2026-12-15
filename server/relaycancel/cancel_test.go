package relaycancel

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
)

func TestBindCancelAndAlreadyCancelled(t *testing.T) {
	r := New(time.Minute)
	ctx, release := r.Bind(context.Background(), "token-a")
	if ctx.Err() != nil {
		t.Fatalf("new context cancelled: %v", ctx.Err())
	}
	r.Cancel("token-a")
	if ctx.Err() != context.Canceled {
		t.Fatalf("token cancel left context %v, want context.Canceled", ctx.Err())
	}
	release() // releasing after cancellation is harmless

	// a request arriving just after the cancellation is cancelled at once
	late, lateRelease := r.Bind(context.Background(), "token-a")
	if late.Err() != context.Canceled {
		t.Fatalf("late request context %v, want context.Canceled", late.Err())
	}
	lateRelease()

	other, otherRelease := r.Bind(context.Background(), "token-b")
	r.Cancel("token-a")
	if other.Err() != nil {
		t.Fatalf("cancelling token-a affected token-b: %v", other.Err())
	}
	otherRelease()
}

func TestSharedTokenCancelsAllItsRequests(t *testing.T) {
	r := New(time.Minute)
	one, releaseOne := r.Bind(context.Background(), "frame")
	two, releaseTwo := r.Bind(context.Background(), "frame")
	r.Cancel("frame")
	if one.Err() != context.Canceled || two.Err() != context.Canceled {
		t.Fatalf("contexts after cancel: %v, %v", one.Err(), two.Err())
	}
	releaseOne()
	releaseTwo()
}

func TestCancelledTokenExpires(t *testing.T) {
	r := New(10 * time.Millisecond)
	r.Cancel("token")
	time.Sleep(25 * time.Millisecond)
	ctx, release := r.Bind(context.Background(), "token")
	if ctx.Err() != nil {
		t.Fatalf("expired cancelled token still cancels: %v", ctx.Err())
	}
	release()
}

func TestTokenReadsHeaderOrQueryAndRejectsInvalid(t *testing.T) {
	app := fiber.New()
	app.Get("/t", func(c *fiber.Ctx) error {
		return c.SendString(Token(c))
	})
	for _, tc := range []struct{ url, header, want string }{
		{"/t", "", ""},
		{"/t?_rt=query-token", "", "query-token"},
		{"/t?_rt=query-token", "header-token", "header-token"},
		{"/t?_rt=" + strings.Repeat("x", 129), "", ""},
		{"/t?_rt=bad%20token", "", ""},
	} {
		req := httptest.NewRequest(http.MethodGet, tc.url, nil)
		if tc.header != "" {
			req.Header.Set(Header, tc.header)
		}
		res, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if string(body) != tc.want {
			t.Errorf("%s header %q read %q, want %q", tc.url, tc.header, body, tc.want)
		}
	}
}

func TestHandleCancelCancelsToken(t *testing.T) {
	previous := Default
	Default = New(time.Minute)
	t.Cleanup(func() { Default = previous })

	app := fiber.New()
	app.Post(Path, HandleCancel)
	app.Get(Path, HandleCancel)
	ctx, release := Bind(context.Background(), "from-client")
	defer release()

	res, err := app.Test(httptest.NewRequest(http.MethodPost, Path, strings.NewReader("from-client")))
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusNoContent {
		t.Fatalf("cancel endpoint returned %d, want 204", res.StatusCode)
	}
	if ctx.Err() != context.Canceled {
		t.Fatalf("context after cancel endpoint: %v, want context.Canceled", ctx.Err())
	}
	res, err = app.Test(httptest.NewRequest(http.MethodGet, Path, nil))
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("GET cancel endpoint returned %d, want 405", res.StatusCode)
	}
}
