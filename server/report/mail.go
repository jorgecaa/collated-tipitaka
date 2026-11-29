package report

// A report is also sent by email to the maintainer when the server is given an SMTP account in its
// environment (on an install, an EnvironmentFile of the systemd unit, readable only by root):
//
//	REPORT_MAIL_TO        the address the reports go to
//	REPORT_SMTP_HOST      e.g. smtp.gmail.com
//	REPORT_SMTP_PORT      587 (STARTTLS), the default
//	REPORT_SMTP_USER      the account, e.g. the same Gmail address
//	REPORT_SMTP_PASSWORD  its password; for Gmail an app password
//
// Without them reports are only kept in reports.db. The mail is sent after the report is kept and
// apart from the answer, so a slow or failing mail server neither delays nor loses a report.

import (
	"fmt"
	"log"
	"mime"
	"net/smtp"
	"os"
	"strings"
	"time"
)

type mailer struct {
	to, host, port, user, password string
}

var mail *mailer

func initMail() {
	m := &mailer{
		to: os.Getenv("REPORT_MAIL_TO"), host: os.Getenv("REPORT_SMTP_HOST"), port: os.Getenv("REPORT_SMTP_PORT"),
		user: os.Getenv("REPORT_SMTP_USER"), password: os.Getenv("REPORT_SMTP_PASSWORD"),
	}
	if m.to == "" || m.host == "" || m.user == "" || m.password == "" {
		log.Printf("reports: kept in reports.db only (no REPORT_MAIL_TO / REPORT_SMTP_* set)")
		return
	}
	if m.port == "" {
		m.port = "587"
	}
	mail = m
	log.Printf("reports: also sent by email through %s", m.host)
}

// one line of a header without line breaks, so that nothing the reader typed can add a header
func headerValue(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

func sendMail(id int64, r request, created string) {
	if mail == nil {
		return
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Report %d, %s\n\n%s\n\n", id, created, r.Message)
	fmt.Fprintf(&b, "Word: %s (%s)\nText: %s, line %d", r.Context.Word, r.Context.Roman, r.Context.File, r.Context.Line)
	if r.Context.Para != "" {
		fmt.Fprintf(&b, ", paragraph %s", r.Context.Para)
	}
	fmt.Fprintf(&b, "\nLink: %s\n", r.Context.Link)
	for _, note := range r.Context.Notes {
		fmt.Fprintf(&b, "Note: %s\n", note)
	}
	fmt.Fprintf(&b, "Script: %s, language: %s\n", r.Context.Script, r.Context.Language)
	if r.Name != "" || r.Email != "" {
		fmt.Fprintf(&b, "\nFrom: %s <%s>\n", r.Name, r.Email)
	}

	subject := fmt.Sprintf("Report %d: %s", id, headerValue(r.Context.Word))
	header := []string{
		"From: " + mail.user,
		"To: " + mail.to,
		"Subject: " + mime.QEncoding.Encode("utf-8", subject),
		"Date: " + time.Now().Format(time.RFC1123Z),
		"MIME-Version: 1.0",
		"Content-Type: text/plain; charset=utf-8",
		"Content-Transfer-Encoding: 8bit",
	}
	if r.Email != "" {
		header = append(header, "Reply-To: "+headerValue(r.Email))
	}
	body := strings.Join(header, "\r\n") + "\r\n\r\n" + strings.ReplaceAll(b.String(), "\n", "\r\n")
	auth := smtp.PlainAuth("", mail.user, mail.password, mail.host)
	if err := smtp.SendMail(mail.host+":"+mail.port, auth, mail.user, []string{mail.to}, []byte(body)); err != nil {
		log.Printf("report %d kept, but not mailed: %s", id, err)
	}
}
