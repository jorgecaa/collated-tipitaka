// Injected at the end of the gandhari.org page that server/dop relays to the DoP tab of the
// reader's dictionary panel. Adapted from ../testgandhari/embed/embed.js.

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


// Opens the dictionary at the word given in the URL (?q=word&t=L|S|E). It runs at the end of
// <body>, before the page's onload calls initSearch(), which reads the search box.
(function () {
  var params = new URLSearchParams(window.location.search);
  var q = params.get('q');
  if (!q) { return; }

  var box = document.getElementById('searchBox');
  if (box) { box.value = q; }

  var t = (params.get('t') || 'L').toUpperCase();
  var type = document.getElementById('searchtype');
  if (type && ['L', 'S', 'E', 'B'].indexOf(t) >= 0) { type.value = t; }
})();

// Puts the article right below the line of authors. The page places it at a distance in pixels
// that does not fit without its menus or at other widths.
(function () {
  var byline = document.getElementById('byline');
  var def = document.getElementById('gd3definition');
  if (!byline || !def) { return; }

  function place() {
    var end = byline.getBoundingClientRect().bottom
            - parseFloat(getComputedStyle(byline).paddingBottom);
    def.style.setProperty('top', Math.round(end + 8) + 'px', 'important');
  }

  // the title and the authors arrive after the page has loaded
  if (window.ResizeObserver) { new ResizeObserver(place).observe(byline); }
  window.addEventListener('resize', place);
  place();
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
