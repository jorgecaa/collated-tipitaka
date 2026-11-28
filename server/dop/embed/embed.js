// Injected at the end of the gandhari.org page that server/dop relays to the DoP tab of the
// reader's dictionary panel. Adapted from ../testgandhari/embed/embed.js.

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
