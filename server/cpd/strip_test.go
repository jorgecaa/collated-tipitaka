package cpd

import (
	"strings"
	"testing"
)

func TestStripTrackers(t *testing.T) {
	page := `<html><head><script src="/static/app.js"></script></head><body><p>entry</p>
        <!-- Piwik -->
        <script type="text/javascript">
          var _paq = _paq || [];
          (function() { var u="//webstats.dh.uni-koeln.de/"; _paq.push(['setTrackerUrl', u+'matomo.php']); })();
        </script>
        <noscript><p><img src="//webstats.dh.uni-koeln.de/matomo.php?idsite=18" alt="" /></p></noscript>
        <!-- End Piwik Code -->
<script>var _paq = []; _paq.push(['trackPageView']);</script>
<script src="/_embed/embed.js"></script></body></html>`
	got := string(stripTrackers([]byte(page)))
	for _, gone := range []string{"matomo", "webstats", "_paq", "Piwik"} {
		if strings.Contains(got, gone) {
			t.Errorf("%q left in the page:\n%s", gone, got)
		}
	}
	for _, kept := range []string{`<script src="/static/app.js"></script>`, "<p>entry</p>", `<script src="/_embed/embed.js"></script>`} {
		if !strings.Contains(got, kept) {
			t.Errorf("%q removed from the page:\n%s", kept, got)
		}
	}
}
