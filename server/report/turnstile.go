package report

// Cloudflare Turnstile, the "verify you are human" box of the report dialog, when the server's
// environment gives its keys (on an install, the same EnvironmentFile as the mail):
//
//	TURNSTILE_SITE_KEY  the public key of the widget, sent to the reader by GET /report/config
//	TURNSTILE_SECRET    its secret key, with which each report's token is checked at Cloudflare
//
// Without them the dialog shows no box and reports are taken as before (the hidden field and the
// limit per address still apply).

import (
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"os"
	"time"

	"github.com/gofiber/fiber/v2"
)

const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

var (
	turnstileSiteKey string
	turnstileSecret  string
	verifyClient     = &http.Client{Timeout: 10 * time.Second}
)

func initTurnstile() {
	turnstileSiteKey, turnstileSecret = os.Getenv("TURNSTILE_SITE_KEY"), os.Getenv("TURNSTILE_SECRET")
	if turnstileSiteKey == "" || turnstileSecret == "" {
		turnstileSiteKey, turnstileSecret = "", ""
		log.Printf("reports: no human check (no TURNSTILE_SITE_KEY / TURNSTILE_SECRET set)")
		return
	}
	log.Printf("reports: checked with Cloudflare Turnstile")
}

// Config answers GET /report/config: {turnstile: the site key, or "" when there is no check}.
func Config(c *fiber.Ctx) error {
	c.Set("Cache-Control", "no-cache")
	return c.JSON(fiber.Map{"turnstile": turnstileSiteKey})
}

// whether Cloudflare confirms the token of the widget; true when there is no check
func verified(token, address string) bool {
	if turnstileSecret == "" {
		return true
	}
	if token == "" {
		return false
	}
	resp, err := verifyClient.PostForm(siteverify,
		url.Values{"secret": {turnstileSecret}, "response": {token}, "remoteip": {address}})
	if err != nil {
		log.Printf("report: Turnstile not reached: %s", err)
		return false
	}
	defer resp.Body.Close()
	var answer struct {
		Success bool     `json:"success"`
		Errors  []string `json:"error-codes"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&answer); err != nil {
		log.Printf("report: Turnstile answer unreadable: %s", err)
		return false
	}
	if !answer.Success {
		log.Printf("report: Turnstile refused the token: %v", answer.Errors)
	}
	return answer.Success
}
