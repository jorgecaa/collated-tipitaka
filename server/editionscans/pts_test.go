package editionscans

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"

	"github.com/gofiber/fiber/v2"
)

func TestPTSVolumeMedia(t *testing.T) {
	root := t.TempDir()
	app := fiber.New()
	if err := RegisterPTS(app, root); err != nil {
		t.Fatal(err)
	}
	volumes := []struct {
		volume      string
		image, text bool
	}{
		{"Nett/0", false, false}, {"Peṭ/0", false, false},
		{"Dhp/0", false, true}, {"Tha-ap/I", false, true}, {"Tha-ap/II", false, true},
		{"Bv/0", false, true}, {"Cp/0", false, true}, {"Vv/0", false, true}, {"Pv/0", false, true},
		{"Khp/0", false, true}, {"Snp/0", false, true}, {"Nidd/I", false, true}, {"DN/I", true, true},
	}
	for _, volume := range volumes {
		for _, media := range []struct {
			prefix, extension string
			allowed           bool
		}{
			{"pts", ".jpg", volume.image}, {"text/pts", ".txt", volume.text},
		} {
			asset := media.prefix + "/" + volume.volume + "/1" + media.extension
			t.Run(asset, func(t *testing.T) {
				file := filepath.Join(root, asset)
				if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(file, []byte("fixture"), 0o644); err != nil {
					t.Fatal(err)
				}
				endpoint := (&url.URL{Path: "/edition-scans/" + asset}).String()
				response, err := app.Test(httptest.NewRequest(http.MethodGet, endpoint, nil))
				if err != nil {
					t.Fatal(err)
				}
				defer response.Body.Close()
				want := http.StatusNotFound
				if media.allowed {
					want = http.StatusOK
				}
				if response.StatusCode != want {
					t.Fatalf("got HTTP %d, want %d", response.StatusCode, want)
				}
			})
		}
	}
}
