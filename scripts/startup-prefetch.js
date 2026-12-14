// Inlined into the <head> of index.html by the build (vite.config.js, startupHead), before the
// style sheet and the bundle: asks at once for what the first view needs, instead of after the
// bundle is downloaded and run. The modules take these requests from window.tipitakaStartup:
//   tree    full-tree.json (PitakaTree.initialize), when there is a text to show
//   texts   {fileId: [text, apparatus or null, sub-paragraph counts or null]} for the file of the link (?a=) and, on desktop, the kept tabs,
//           the same files as the startup prefetch in index.js (FileDisplay.prefetch)
//   errata  scans/vri_errata.json, needed as soon as a text is shown (scan-panel.js), likewise
// Plain ES5 without modules: it runs as it is, also on Chrome 51. When something fails here the
// modules ask again, as they would without it.
(function () {
    var startup = window.tipitakaStartup = { texts: {} };
    // Apply the mobile layout before the first paint. The small static home in index.html remains
    // visible until the interactive reader takes over, with no flash of the desktop interface.
    var mobile = window.matchMedia && window.matchMedia('(max-width: 64em)').matches;
    if (mobile) document.documentElement.classList.add('mobile-starting');
    if (!window.fetch || !window.Promise) return;
    var withApparatus = {};
    /* the files that have a critical apparatus, written by the build */
    __APPARATUS_FILES__.forEach(function (id) { withApparatus[id] = true; });
    function get(url, json, cache) {
        return fetch(url, { credentials: 'same-origin', cache: cache || 'default' }).then(function (r) {
            if (!r.ok) throw new Error(url + ': ' + r.status);
            return json ? r.json() : r.text();
        });
    }
    // quiet copies: an unhandled rejection is not logged; the modules see the failure themselves
    function kept(p) { p['catch'](function () { }); return p; }
    try {
        var ids = [];
        var link = /[?&]a=([^&#]*)/.exec(location.search);
        if (link) ids.push(decodeURIComponent(link[1].replace(/\+/g, ' ')).split('-')[0]);
        // Keep this breakpoint in step with mobile-reader.js. The mobile home does not restore
        // desktop tabs, so asking for their texts would waste bandwidth and compete with startup.
        if (!mobile) {
            var state = null;
            try { state = JSON.parse(localStorage.getItem('tabs')); } catch (e) { /* nothing kept */ }
            var open = state && Array.isArray(state.open) ? state.open : [];
            if (state && open[state.active]) ids.push(open[state.active].fileId);
            open.forEach(function (view) { if (view) ids.push(view.fileId); });
        }
        ids.forEach(function (id) {
            if (typeof id != 'string' || !/^[\w-]+$/.test(id) || startup.texts[id]) return;
            startup.texts[id] = [kept(get('./text/' + id + '.txt', false)),
                withApparatus[id] ? kept(get('./apparatus/' + id + '.json', true, 'no-cache')['catch'](function () { return null; })) : null,
                kept(get('./subparagraphs/' + id + '.json', true)['catch'](function () { return null; }))];
        });
        // only with a text to show: then the text waits for the tree. Without one, asking for the tree
        // here delays the bundle (measured: home page LCP ~1.1-2.2 s -> ~2.7 s at 250 ms, 5 Mbit/s)
        if (!Object.keys(startup.texts).length) return;
        startup.tree = kept(get('./json/full-tree.json', true));
        startup.errata = kept(get('/scans/vri_errata.json', true)['catch'](function () { return {}; }));
    } catch (e) { /* the modules ask for what they need */ }
})();
