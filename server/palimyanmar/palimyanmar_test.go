package palimyanmar

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/backend"
)

// The answers of the route, read from the database built by tools/pali-myanmar/build.mjs; the
// test is skipped where it has not been built (it is not committed).
func TestLookup(t *testing.T) {
	dir, _ := filepath.Abs(filepath.Join("..", "..", "server-data"))
	if _, err := os.Stat(filepath.Join(dir, "db/pali-myanmar.db")); err != nil {
		t.Skip("pali-myanmar.db not built")
	}
	backend.Init(dir)
	app := fiber.New()
	app.Get("/pali-myanmar/lookup", HandleLookup)
	ask := func(query string) (int, map[string]any) {
		res, err := app.Test(httptest.NewRequest(http.MethodGet, "/pali-myanmar/lookup?"+query, nil))
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(res.Body)
		answer := map[string]any{}
		json.Unmarshal(body, &answer)
		return res.StatusCode, answer
	}

	status, answer := ask("d=tip&q=bhikkhūnaṃ,bhikkhu")
	if status != 200 || answer["alike"] != false || len(answer["keys"].([]any)) != 1 || answer["entries"] != nil {
		t.Fatalf("keys of bhikkhu: %d %v", status, answer)
	}
	status, answer = ask("d=hok&q=dhamma&entries=1")
	if status != 200 || len(answer["entries"].([]any)) == 0 {
		t.Fatalf("entries of dhamma: %d %v", status, answer)
	}
	status, answer = ask("d=tip&q=pathavi")
	if status != 200 || answer["alike"] != true || len(answer["keys"].([]any)) == 0 {
		t.Fatalf("pathavi spelt alike: %d %v", status, answer)
	}
	// the roots: a root of DPD found by its traditional names (√gam: gamu), where DPD's extraction is
	if _, err := os.Stat(filepath.Join(dir, dpdPanelPath)); err == nil {
		status, answer = ask("d=dhatu&q=" + url.QueryEscape("√gam") + "&entries=1")
		if status != 200 || len(answer["entries"].([]any)) == 0 {
			t.Fatalf("roots of √gam: %d %v", status, answer)
		}
	}
	if status, _ = ask("d=other&q=gam"); status != 400 {
		t.Fatalf("an unknown dictionary: %d", status)
	}
}

// The Pāḷi–Thai tab, from the database built by tools/pali-thai/build.mjs (skipped where it is not
// built): a lemma of DPD finds the Thai term whose spelling folds to it (kusala: กุศล)
func TestThaiLookup(t *testing.T) {
	dir, _ := filepath.Abs(filepath.Join("..", "..", "server-data"))
	if _, err := os.Stat(filepath.Join(dir, "db/pali-thai.db")); err != nil {
		t.Skip("pali-thai.db not built")
	}
	backend.Init(dir)
	app := fiber.New()
	app.Get("/pali-thai/lookup", HandleThaiLookup)
	res, err := app.Test(httptest.NewRequest(http.MethodGet, "/pali-thai/lookup?d=pth&q=kusala&entries=1", nil))
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(res.Body)
	answer := map[string]any{}
	json.Unmarshal(body, &answer)
	entries, _ := answer["entries"].([]any)
	if res.StatusCode != 200 || len(entries) == 0 || entries[0].(map[string]any)["h"] != "กุศล" {
		t.Fatalf("kusala: %d %v", res.StatusCode, answer)
	}
	res, _ = app.Test(httptest.NewRequest(http.MethodGet, "/pali-thai/lookup?d=tip&q=kusala", nil))
	if res.StatusCode != 400 {
		t.Fatalf("a Myanmar dictionary asked of the Thai database: %d", res.StatusCode)
	}
}
