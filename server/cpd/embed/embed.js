// Injected at the end of the pages of cpd.uni-koeln.de that server/cpd relays to the CPD tab of the
// reader's dictionary panel. On the page of the search it looks up the word given in the URL
// (?q=word), written as the CPD asks, without dots and accents, and opens the first entry that is
// the word itself, or else the first entry found.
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
