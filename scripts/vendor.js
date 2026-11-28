// The libraries the reader's modules use as globals (ClipboardJS, dialogPolyfill),
// bundled with them so that they carry a hash of their content in their name and are kept a year
// by the browser (they were plain <script> tags, revalidated every hour). Imported first by
// index.js: its other imports run after this module, with the globals already set.
// clipboard 2.0.0 is the npm package (byte for byte the copy vendored before);
// vendor/dialog-polyfill.js is the vendored copy, a version between 0.4.10 and 0.5.0 that npm
// does not have, which sets window.dialogPolyfill itself.

// its package names a module file it does not ship: the built file, the one vendored before
import ClipboardJS from 'clipboard/dist/clipboard.min.js';
import '../vendor/dialog-polyfill.js';

window.ClipboardJS = ClipboardJS;
