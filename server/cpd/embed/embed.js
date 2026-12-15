// Injected at the end of the pages of cpd.uni-koeln.de that server/cpd relays to the CPD tab of the
// reader's dictionary panel. On the page of the search it looks up the word given in the URL
// (?q=word), written as the CPD asks, without dots and accents, and opens the first entry that is
// the word itself, or else the first entry found.

// Sends the view's cancellation token with the page's XMLHttpRequests and fetches, so that the
// relay can cancel them when the tab of the dictionary panel is left (_rt in the page URL).
(function () {
  var params = new URLSearchParams(window.location.search);
  var token = params.get('_rt');
  if (!token) { return; }
  window.__tipitakaRequestToken = token;
  try {
    var open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function () {
      this.__tipitakaToken = token;
      return open.apply(this, arguments);
    };
    var send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      if (this.__tipitakaToken) {
        try { this.setRequestHeader('X-Request-Token', this.__tipitakaToken); } catch (e) {}
      }
      return send.apply(this, arguments);
    };
  } catch (e) {}
  if (window.fetch && window.Headers) {
    var originalFetch = window.fetch;
    window.fetch = function (input, init) {
      init = init || {};
      try {
        var headers = new Headers(init.headers || (input && input.headers) || {});
        headers.set('X-Request-Token', token);
        init.headers = headers;
      } catch (e) {}
      return originalFetch.call(this, input, init);
    };
  }
})();

(function () {
  var params = new URLSearchParams(window.location.search);
  var q = params.get('q');
  var box = document.getElementById('query');
  var form = document.getElementById('form');
  if (!q || !box || !form || !window.jQuery) { return; }

  var plain = function (s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  };
  var word = plain(q);
  box.value = word;

  // when the list of entries comes, open the one that is the word
  var entries = document.getElementById('entries');
  var opened = false;
  new MutationObserver(function () {
    if (opened) { return; }
    var links = entries.querySelectorAll('a[data-id]');
    if (!links.length) { return; }
    opened = true;
    var pick = links[0];
    for (var i = 0; i < links.length; i++) {
      var text = links[i].cloneNode(true);
      Array.prototype.forEach.call(text.querySelectorAll('sup'), function (s) { s.remove(); });
      if (plain(text.textContent.trim()) === word) { pick = links[i]; break; }
    }
    pick.classList.add('cpd-open');
    window.jQuery(pick).trigger('click');
  }).observe(entries, { childList: true, subtree: true });

  window.jQuery(function () { window.jQuery(form).trigger('submit'); });
})();


// A word double-clicked inside the DoP or CPD page asks the reader to look it up in this same
// dictionary tab (the parent panel listens for this message and adds it to the tab's history).
(function () {
  document.addEventListener('dblclick', function (event) {
    var target = event.target;
    if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) {
      return;
    }
    var selection = window.getSelection ? window.getSelection().toString().trim() : '';
    if (!selection || /\s/.test(selection)) { return; }
    try {
      window.parent.postMessage({ type: 'tipitaka-frame-word', word: selection }, '*');
    } catch (e) {}
  });
})();
