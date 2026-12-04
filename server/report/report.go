// Package report receives the problems readers report from the popups of the reader (the
// "Report a problem" button of the apparatus popup and of the grammar card):
//
//	GET  /report/challenge  an ALTCHA challenge, the human check (altcha.go)
//	POST /report            {name?, email?, message, website, altcha, context}
//
// Each report is kept in server-data/db/reports.db, which only this server writes, and, when the
// server is given an SMTP account (mail.go), mailed to the maintainer; it is sent nowhere else,
// since a report may carry the reader's name and email. The reader's address is not kept: it
// is used only in memory, for the limit of reports per address (the column ip, from before,
// stays empty). The field "website" is hidden in the form: only a robot fills it in, and its
// report is dropped.
package report

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gofiber/fiber/v2"
	"github.com/jmoiron/sqlx"
	_ "github.com/mattn/go-sqlite3"
)

const (
	maxMessage = 5000 // characters
	maxName    = 100
	maxEmail   = 200
	maxContext = 4000 // bytes of the context, as JSON
	perAddress = 5    // reports from one address
	perWindow  = 10 * time.Minute
)

var (
	db *sqlx.DB

	sentMutex sync.Mutex
	sent      = map[string][]time.Time{} // address → its reports in the last window
)

// Context: where the reader was when reporting, filled in by the reader
type Context struct {
	Word     string   `json:"word"`     // as shown, in the reader's script
	Roman    string   `json:"roman"`    // the same word in Roman script
	File     string   `json:"file"`     // text file, e.g. 1a1
	Line     int      `json:"line"`     // line of the file
	Para     string   `json:"para"`     // paragraph number, if the line has one
	Link     string   `json:"link"`     // direct link to the line
	Notes    []string `json:"notes"`    // apparatus notes of the word, as printed
	Script   string   `json:"script"`   // Pali script shown
	Language string   `json:"language"` // interface language
}

type request struct {
	Name    string  `json:"name"`
	Email   string  `json:"email"`
	Message string  `json:"message"`
	Website string  `json:"website"` // hidden in the form: filled in only by robots
	Altcha  string  `json:"altcha"`  // the solved ALTCHA challenge (base64 of its JSON)
	Context Context `json:"context"`
}

// Init opens (or creates) the database of reports.
func Init(dbPath string) error {
	if err := os.MkdirAll(filepath.Dir(dbPath), 0o755); err != nil {
		return err
	}
	initMail()
	initAltcha()
	var err error
	if db, err = sqlx.Open("sqlite3", dbPath+"?_busy_timeout=5000"); err != nil {
		return err
	}
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS reports (
		id INTEGER PRIMARY KEY,
		created TEXT NOT NULL,
		name TEXT NOT NULL,
		email TEXT NOT NULL,
		message TEXT NOT NULL,
		word TEXT NOT NULL,
		link TEXT NOT NULL,
		context TEXT NOT NULL,
		ip TEXT NOT NULL,
		issue_url TEXT NOT NULL DEFAULT '' -- from when reports were also opened as GitHub issues; unused
	)`)
	return err
}

func errorAnswer(c *fiber.Ctx, status int, text, code string, params map[string]string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code, "params": params})
}

// whether the address may send one more report now (perAddress in perWindow); if so, it counts
func allowed(address string) bool {
	sentMutex.Lock()
	defer sentMutex.Unlock()
	now := time.Now()
	for a, times := range sent { // forget what is out of the window
		for len(times) > 0 && now.Sub(times[0]) > perWindow {
			times = times[1:]
		}
		if len(times) == 0 {
			delete(sent, a)
		} else {
			sent[a] = times
		}
	}
	if len(sent[address]) >= perAddress {
		return false
	}
	sent[address] = append(sent[address], now)
	return true
}

// Handle answers POST /report with {ok: true} once the report is kept.
func Handle(c *fiber.Ctx) error {
	if db == nil {
		return errorAnswer(c, fiber.StatusServiceUnavailable, "Reports not available", "report-not-saved", nil)
	}
	var r request
	if err := json.Unmarshal(c.Body(), &r); err != nil {
		return errorAnswer(c, fiber.StatusBadRequest, "Malformed report", "bad-request", nil)
	}
	if !allowed(c.IP()) {
		return errorAnswer(c, fiber.StatusTooManyRequests, "Too many reports", "report-too-many", nil)
	}
	if r.Website != "" {
		return c.JSON(fiber.Map{"ok": true}) // a robot: dropped without telling it
	}
	if !verified(r.Altcha) {
		return errorAnswer(c, fiber.StatusForbidden, "Human check failed", "report-not-verified", nil)
	}
	r.Name, r.Email, r.Message = strings.TrimSpace(r.Name), strings.TrimSpace(r.Email), strings.TrimSpace(r.Message)
	if r.Message == "" {
		return errorAnswer(c, fiber.StatusBadRequest, "Empty message", "report-message-missing", nil)
	}
	if utf8.RuneCountInString(r.Message) > maxMessage || utf8.RuneCountInString(r.Name) > maxName ||
		utf8.RuneCountInString(r.Email) > maxEmail {
		return errorAnswer(c, fiber.StatusBadRequest, "Report too long", "report-too-long",
			map[string]string{"max": fmt.Sprint(maxMessage)})
	}
	if r.Email != "" && !strings.Contains(r.Email, "@") {
		return errorAnswer(c, fiber.StatusBadRequest, "Invalid email", "report-email-invalid", nil)
	}
	context, _ := json.Marshal(r.Context)
	if len(context) > maxContext {
		return errorAnswer(c, fiber.StatusBadRequest, "Context too long", "bad-request", nil)
	}
	created := time.Now().UTC().Format(time.RFC3339)
	res, err := db.Exec(`INSERT INTO reports (created, name, email, message, word, link, context, ip)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, created, r.Name, r.Email, r.Message,
		r.Context.Word, r.Context.Link, string(context), "")
	if err != nil {
		log.Printf("report not saved: %s", err)
		return errorAnswer(c, fiber.StatusInternalServerError, "Report not saved", "report-not-saved", nil)
	}
	id, _ := res.LastInsertId()
	go sendMail(id, r, created)
	return c.JSON(fiber.Map{"ok": true})
}
