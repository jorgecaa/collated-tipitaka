package report

// The human check of the report dialog: ALTCHA (altcha.org, MIT), a proof of work that the reader's
// browser solves and this server checks, with no third party. GET /report/challenge gives a
// challenge signed with a key of this server (a SHA-256 of a random salt and a secret number below
// maxNumber); the browser finds the number by trying them all and sends it with the report, and
// the signature proves that the challenge came from here. A solution serves once, and only until
// its challenge expires.
//
// The key is ALTCHA_HMAC_KEY from the server's environment (the same EnvironmentFile as the mail),
// or, without it, a random key made at startup: then challenges given before a restart are no
// longer accepted, and the dialog asks for a new one.

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"log"
	"os"
	"sync"
	"time"

	altcha "github.com/altcha-org/altcha-lib-go"
	"github.com/gofiber/fiber/v2"
)

const (
	// the secret number is below this; the browser hashes every number up to it, half of them on
	// average. Chrome 51 on a desktop took 0.5-3 s for numbers between 12,000 and 79,000 (about
	// 38 µs each, so at most about 4 s); older phones take longer (not measured).
	maxNumber     = 100_000
	challengeLife = 30 * time.Minute // time to write the report
)

var (
	hmacKey string

	usedMutex sync.Mutex
	used      = map[string]time.Time{} // challenges solved (as this server signed them) → when they expire
)

func initAltcha() {
	if hmacKey = os.Getenv("ALTCHA_HMAC_KEY"); hmacKey != "" {
		log.Printf("reports: human check by ALTCHA (key from ALTCHA_HMAC_KEY)")
		return
	}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		log.Fatalf("reports: no random key for ALTCHA: %s", err)
	}
	hmacKey = hex.EncodeToString(key)
	log.Printf("reports: human check by ALTCHA (random key; no ALTCHA_HMAC_KEY set)")
}

// Challenge answers GET /report/challenge with a new ALTCHA challenge
// {algorithm, challenge, maxNumber, salt, signature}.
func Challenge(c *fiber.Ctx) error {
	expires := time.Now().Add(challengeLife)
	challenge, err := altcha.CreateChallenge(altcha.ChallengeOptions{
		Algorithm: altcha.SHA256, MaxNumber: maxNumber, HMACKey: hmacKey, Expires: &expires,
	})
	if err != nil {
		log.Printf("report: no ALTCHA challenge: %s", err)
		return errorAnswer(c, fiber.StatusInternalServerError, "No challenge", "report-not-saved", nil)
	}
	c.Set("Cache-Control", "no-store")
	return c.JSON(challenge)
}

// whether the payload (base64 of the solved challenge as JSON) is a solution of a challenge of this
// server that has not expired and was not used before; if so, it is marked as used
func verified(payload string) bool {
	if payload == "" {
		return false
	}
	ok, err := altcha.VerifySolutionSafe(payload, hmacKey, true)
	if err != nil || !ok {
		return false
	}
	// A solution is marked by the challenge it solves, which this server signed, not by the text
	// sent: the same solution can be written in many ways (a line break in the base64, spaces or
	// another order in the JSON, an extra field) that the library accepts alike.
	decoded, err := base64.StdEncoding.DecodeString(payload)
	if err != nil {
		return false
	}
	var solved altcha.Payload
	if err := json.Unmarshal(decoded, &solved); err != nil || solved.Challenge == "" {
		return false
	}
	key := solved.Challenge
	usedMutex.Lock()
	defer usedMutex.Unlock()
	now := time.Now()
	for p, until := range used { // forget the ones that expired: they are refused anyway
		if now.After(until) {
			delete(used, p)
		}
	}
	if _, seen := used[key]; seen {
		return false
	}
	used[key] = now.Add(challengeLife)
	return true
}
