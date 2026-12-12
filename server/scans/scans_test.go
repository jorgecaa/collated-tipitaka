package scans

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/gofiber/fiber/v2"
)

func setupScansApp(t *testing.T) *fiber.App {
	t.Helper()
	prevIdx, prevDir := idx, scansDir
	t.Cleanup(func() {
		idx, scansDir = prevIdx, prevDir
	})

	root := t.TempDir()
	fixture := index{
		Files: map[string]textFile{
			"ba5": {
				Volumes: map[string]string{"1": "09-mn1-mulapannasa"},
				Marks:   []string{"1.378", "1.380", "1.415", "1.416"},
			},
			"eh1": {
				Volumes: map[string]string{"": "19-kn02-vv-pv-thag-thig"},
				Marks:   []string{".19", ".220"},
			},
			"dup": {
				Volumes: map[string]string{"1": "09-mn1-mulapannasa"},
				Marks:   []string{"1.10", "1.10", "1.12"},
			},
			"ej1": {
				Volumes: map[string]string{
					"1": "20-kn03-apadana-1",
					"2": "21-kn04-apadana-2-bv-cp",
				},
				Marks: []string{"1.430", "2.1"},
			},
		},
		Errata: map[string]map[string]int{
			"eh1": {"0": 219},
			"dup": {"1": 11},
		},
		Folders: map[string]folder{
			"09-mn1-mulapannasa":       {Missing: []int{416, 422}, LastPage: 437},
			"19-kn02-vv-pv-thag-thig":  {Missing: []int{}, LastPage: 434},
			"20-kn03-apadana-1":        {Missing: []int{}, LastPage: 455},
			"21-kn04-apadana-2-bv-cp":  {Missing: []int{}, LastPage: 400},
		},
	}
	raw, err := json.Marshal(fixture)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "vri_index.json"), raw, 0o644); err != nil {
		t.Fatal(err)
	}
	for _, rel := range []string{
		"09-mn1-mulapannasa/0010.png",
		"09-mn1-mulapannasa/0011.png",
		"09-mn1-mulapannasa/0378.png",
		"19-kn02-vv-pv-thag-thig/0219.png",
		"20-kn03-apadana-1/0430.png",
		"21-kn04-apadana-2-bv-cp/0001.png",
	} {
		p := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte("png"), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	if err := Init(root); err != nil {
		t.Fatal(err)
	}
	app := fiber.New()
	app.Get("/scan-ref", HandleScanRef)
	return app
}

func queryScanRef(t *testing.T, app *fiber.App, query string) (int, map[string]any, Response) {
	t.Helper()
	resp, err := app.Test(httptest.NewRequest(http.MethodGet, "/scan-ref?"+query, nil))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()

	var raw map[string]any
	var parsed Response
	dec := json.NewDecoder(resp.Body)
	if err := dec.Decode(&raw); err != nil {
		t.Fatal(err)
	}
	if b, err := json.Marshal(raw); err == nil {
		_ = json.Unmarshal(b, &parsed)
	}
	return resp.StatusCode, raw, parsed
}

func hasNoteCode(r Response, code string) bool {
	for _, n := range r.Notes {
		if n.Code == code {
			return true
		}
	}
	return false
}

func TestHandleScanRefIndexNotLoaded(t *testing.T) {
	prevIdx, prevDir := idx, scansDir
	t.Cleanup(func() { idx, scansDir = prevIdx, prevDir })
	idx = nil

	app := fiber.New()
	app.Get("/scan-ref", HandleScanRef)
	status, raw, _ := queryScanRef(t, app, "file=ba5&m=1.378")
	if status != http.StatusServiceUnavailable {
		t.Fatalf("got HTTP %d, want 503", status)
	}
	if raw["code"] != "scan-index-not-loaded" {
		t.Fatalf("got code %v, want scan-index-not-loaded", raw["code"])
	}
}

func TestHandleScanRefStatuses(t *testing.T) {
	app := setupScansApp(t)

	t.Run("image present", func(t *testing.T) {
		status, _, r := queryScanRef(t, app, "file=ba5&m=1.378&i=0")
		if status != http.StatusOK {
			t.Fatalf("got HTTP %d, want 200", status)
		}
		if r.Status != "ok" || r.Page != 378 || r.Folder != "09-mn1-mulapannasa" || r.Image != "0378.png" || r.URL != "/scans/09-mn1-mulapannasa/0378.png" {
			t.Fatalf("unexpected response: %+v", r)
		}
		if r.LastPage != 437 || len(r.Missing) != 2 {
			t.Fatalf("unexpected volume metadata: lastPage=%d missing=%v", r.LastPage, r.Missing)
		}
	})

	t.Run("page in missing list", func(t *testing.T) {
		status, _, r := queryScanRef(t, app, "file=ba5&m=1.416")
		if status != http.StatusOK {
			t.Fatalf("got HTTP %d, want 200", status)
		}
		if r.Status != "missing" || !hasNoteCode(r, "scan-page-not-scanned") {
			t.Fatalf("unexpected missing response: %+v", r)
		}
	})

	t.Run("page with no image", func(t *testing.T) {
		status, _, r := queryScanRef(t, app, "file=ba5&m=1.415")
		if status != http.StatusOK {
			t.Fatalf("got HTTP %d, want 200", status)
		}
		if r.Status != "no_image" || !hasNoteCode(r, "scan-no-image") {
			t.Fatalf("unexpected no_image response: %+v", r)
		}
	})
}

func TestHandleScanRefErrataAndAmbiguity(t *testing.T) {
	app := setupScansApp(t)

	t.Run("erratum corrected by position", func(t *testing.T) {
		status, _, r := queryScanRef(t, app, "file=eh1&m=.19&i=0")
		if status != http.StatusOK {
			t.Fatalf("got HTTP %d, want 200", status)
		}
		if r.Status != "ok" || r.Page != 219 || r.Image != "0219.png" || !hasNoteCode(r, "scan-erratum-corrected") {
			t.Fatalf("unexpected erratum response: %+v", r)
		}
	})

	t.Run("erratum corrected without i when mark is unique", func(t *testing.T) {
		status, _, r := queryScanRef(t, app, "file=eh1&m=.19")
		if status != http.StatusOK || r.Page != 219 || !hasNoteCode(r, "scan-erratum-corrected") {
			t.Fatalf("got status=%d resp=%+v", status, r)
		}
	})

	t.Run("position out of range returns 400", func(t *testing.T) {
		for _, q := range []string{"file=eh1&m=.19&i=-1", "file=eh1&m=.19&i=5", "file=eh1&m=.19&i=abc"} {
			status, raw, _ := queryScanRef(t, app, q)
			if status != http.StatusBadRequest || raw["code"] != "bad-request" {
				t.Fatalf("%s: got HTTP %d code=%v, want 400 bad-request", q, status, raw["code"])
			}
		}
	})

	t.Run("position mismatch returns 400", func(t *testing.T) {
		status, raw, _ := queryScanRef(t, app, "file=eh1&m=.19&i=1")
		if status != http.StatusBadRequest || raw["code"] != "bad-request" {
			t.Fatalf("got HTTP %d code=%v, want 400 bad-request", status, raw["code"])
		}
	})

	t.Run("ambiguous mark warns without i and resolves with i", func(t *testing.T) {
		status, _, r := queryScanRef(t, app, "file=dup&m=1.10")
		if status != http.StatusOK || r.Page != 10 || !hasNoteCode(r, "scan-mark-ambiguous") {
			t.Fatalf("ambiguous without i: status=%d resp=%+v", status, r)
		}
		status, _, r = queryScanRef(t, app, "file=dup&m=1.10&i=1")
		if status != http.StatusOK || r.Page != 11 || r.Image != "0011.png" || !hasNoteCode(r, "scan-erratum-corrected") {
			t.Fatalf("ambiguous with i=1: status=%d resp=%+v", status, r)
		}
		status, _, r = queryScanRef(t, app, "file=dup&m=1.10&i=0")
		if status != http.StatusOK || r.Page != 10 || hasNoteCode(r, "scan-erratum-corrected") {
			t.Fatalf("ambiguous with i=0: status=%d resp=%+v", status, r)
		}
	})
}

func TestHandleScanRefErrorsAndMultiVolume(t *testing.T) {
	app := setupScansApp(t)

	t.Run("unknown file returns 404", func(t *testing.T) {
		status, raw, _ := queryScanRef(t, app, "file=3a1&m=1.1")
		if status != http.StatusNotFound || raw["code"] != "scan-no-file" {
			t.Fatalf("got HTTP %d code=%v, want 404 scan-no-file", status, raw["code"])
		}
	})

	t.Run("non-Myanmar or invalid marks return 400 or 404", func(t *testing.T) {
		// No dot or non-numeric page -> 400 scan-invalid-mark
		for _, m := range []string{"123", "1.abc", ""} {
			status, raw, _ := queryScanRef(t, app, "file=ba5&m="+m)
			if status != http.StatusBadRequest || raw["code"] != "scan-invalid-mark" {
				t.Fatalf("m=%q: got HTTP %d code=%v, want 400 scan-invalid-mark", m, status, raw["code"])
			}
		}
		// Roman-numeral volume (e.g. PTS "I.123") parses volume "I" -> 404 scan-unexpected-volume
		status, raw, _ := queryScanRef(t, app, "file=ba5&m=I.123")
		if status != http.StatusNotFound || raw["code"] != "scan-unexpected-volume" {
			t.Fatalf("m=I.123: got HTTP %d code=%v, want 404 scan-unexpected-volume", status, raw["code"])
		}
	})

	t.Run("file spanning volumes 1 and 2 maps each volume to its folder", func(t *testing.T) {
		status, _, r1 := queryScanRef(t, app, "file=ej1&m=1.430")
		if status != http.StatusOK || r1.Status != "ok" || r1.Folder != "20-kn03-apadana-1" || r1.Image != "0430.png" {
			t.Fatalf("volume 1: status=%d resp=%+v", status, r1)
		}
		status, _, r2 := queryScanRef(t, app, "file=ej1&m=2.1")
		if status != http.StatusOK || r2.Status != "ok" || r2.Folder != "21-kn04-apadana-2-bv-cp" || r2.Image != "0001.png" {
			t.Fatalf("volume 2: status=%d resp=%+v", status, r2)
		}
	})
}

func TestAddIndexCommentaryScans(t *testing.T) {
	app := setupScansApp(t)
	t.Cleanup(func() { folderDirs = map[string]string{} })
	other := t.TempDir()
	add := index{
		Files:   map[string]textFile{"ga1": {Volumes: map[string]string{"1": "a11-mn1-mulapannasa-1"}, Marks: []string{"1.5", "1.6"}}},
		Folders: map[string]folder{"a11-mn1-mulapannasa-1": {LastPage: 429, Missing: []int{420, 421}}},
	}
	data, _ := json.Marshal(add)
	if err := os.WriteFile(filepath.Join(other, "vri_index.json"), data, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(other, "a11-mn1-mulapannasa-1"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(other, "a11-mn1-mulapannasa-1", "0005.png"), []byte("png"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := AddIndex(other); err != nil {
		t.Fatal(err)
	}
	status, _, r := queryScanRef(t, app, "file=ga1&m=1.5")
	if status != http.StatusOK || r.Status != "ok" || r.URL != "/scans/a11-mn1-mulapannasa-1/0005.png" || r.LastPage != 429 {
		t.Fatalf("got HTTP %d, %+v", status, r)
	}
	if _, _, r := queryScanRef(t, app, "file=ga1&m=1.420"); r.Status != "missing" {
		t.Fatalf("page 420: got status %q, want missing", r.Status)
	}
	if _, _, r := queryScanRef(t, app, "file=ba5&m=1.378"); r.Status == "" {
		t.Fatalf("the root index was lost: %+v", r)
	}
	if err := AddIndex(other); err == nil {
		t.Fatal("adding the same texts twice must fail")
	}
}
