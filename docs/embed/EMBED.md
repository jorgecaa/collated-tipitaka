# The embedded reader (embed.html)

The reader without its tree, tabs, toolbar or dictionary panel, to be shown inside another
application: one text, with its critical apparatus and the scans of the editions, its page marks
and the grammar card. It is served by the same server as the whole site, at `/embed.html`, and
built with it (`npm run build`, second entry of `vite.config.js`). Its code is `scripts/embed.js`.

The application talks to it in both directions: it opens texts and sets the look; the page tells it
what happened and which word the reader chose. In a Qt WebEngine view this goes through
`QWebChannel`; `docs/embed/pyqt_example.py` is a working PyQt6 window.

API version: **1**. A change that breaks this contract is a new version (`API_VERSION` in
`scripts/embed.js`); additions keep the version.

## Address

```
/embed.html?ref=MN%2022
/embed.html?ref=SN%2022.1&lang=es&theme=dark&size=18
/embed.html?a=1a2-189
```

| Parameter | Meaning |
|---|---|
| `ref` | A reference as the VRI edition prints it, the notation of the go-to box: `DN 2`, `MN 10`, `SN 22.59`, `AN 3.65`, `Dhp 1-20`, `Ja 1`, `Vin I.1`. Spaces may be left out (`MN22`); a hyphen is a range, not a separator (`MN-22` is not a reference). Looked up in `data/reference-index.json`. |
| `a` | A file and a line, as the links of the whole site: `1a2-189`. Used when there is no `ref`. |
| `lang` | The interface language (`en`, `es`, `hi`, `si`, `th`, `my`, `km`, `lo`, `bn`), which also sets the script of the Pāli. |
| `theme` | `light` or `dark`; without it, the reader's saved choice or the system's. |
| `size` | The size of the text in pixels, 10 to 48. |
| `translation` | `on` shows the translation under each paragraph (E-Piṭaka's, AI-assisted, in the interface language, when the text has one); `off`, the default, hides it. The saved setting of the whole site is not changed. |

Encode the reference (`QUrlQuery`, `encodeURIComponent`): `MN 22` is `MN%2022`.

## From the application to the page

`window.tipitakaEmbed`, called with `runJavaScript` in Qt:

| Call | Does | Answers (a promise) |
|---|---|---|
| `open(ref)` | Opens the text of a reference, without reloading the page. | `{ok: true, fileId, line}` or `{ok: false, code}` |
| `openFile(fileId, line)` | Opens a file at a line. | the same |
| `setTheme(theme)` | `light` or `dark` (anything else: the saved choice or the system's). | — |
| `setTextSize(px)` | The size of the text, 10 to 48 px. | `true`, or `false` when out of range |
| `setTranslation(on)` | `true` or `"on"` shows the translation under each paragraph; anything else hides it. | — |
| `selection()` | The text selected in the page, as shown. | a string |
| `connect()` | Opens the Qt channel, if it was not open when the page started. | `true` when open or opening |
| `version` | The API version. | `1` |

## From the page to the application

Each event has a type and an object of data:

| Type | When | Data |
|---|---|---|
| `ready` | The page has started. | `{version}` |
| `loaded` | A text was opened. | `{ref, fileId, line}` (`ref` only when opened by one) |
| `not-found` | A text could not be opened. | `{ref, code}` or `{fileId, code}`; `code`: `not-a-reference`, `unknown-reference`, `failed` |
| `word` | A word was chosen in the text or in a popup: a double click, or a drag over one word. On the whole site this opens the dictionary panel; here the application decides what to show. | `{word, roman, fileId, line}`: the word as shown (in the reader's script, lower case, without punctuation), the same in Roman script (for a dictionary: the site's own `GET /dpd/entry?q=` answers DPD's entries in JSON), the file and the line |

They are delivered in two ways at once:

- **Qt**: the page calls `event(type, json)` on the object the application registered on its
  `QWebChannel` as `tipitakaHost` (`json` is the data as a JSON string). The page needs
  `qwebchannel.js`, which the application puts into it from Qt's resources
  (`:/qtwebchannel/qwebchannel.js`) with a `QWebEngineScript` in the main world at document
  creation; the site's Content Security Policy does not block it (checked with PyQt 6.10, Qt 6.10).
  Events sent before the channel opens are kept (at most 100) and delivered when it opens.
- **Any page**: a `tipitaka-embed` event on `window`, with `{type, ...data}` as its `detail`.

## What the application should do

- Use a profile of its own, kept on disk (`QWebEngineProfile("name", app)`), so that the reader's
  settings and the browser's cache outlast the application; the profile must outlive its pages.
- Open in the system's browser the addresses that are not the embedded page: the link to the whole
  site at the bottom right (`target="_blank"`, so `createWindow`) and any other link
  (`acceptNavigationRequest`).
- Show the definitions of the `word` events where it wants: in its own widgets, or not at all.

## What it shows and what it does not

Shown: the text, the apparatus and its popup, the scans of the national editions (from the popup and
from the Thai and PTS page marks), the grammar card, the report dialog, a message when a text cannot
be opened, and a link to the same text in the whole site.

Shown when asked for (`translation=on`): the translation under each paragraph.

Not shown: the tree, the tabs, the toolbar, the search, the bookmarks, the dictionary panel, the
Myanmar scan panel, the commentary buttons and the location strip.

## Licences

The grammar card shows data of the Digital Pāḷi Dictionary under CC BY-NC-SA 4.0, which allows
only non-commercial use; an application that is sold, or that serves a commercial purpose, may not
show it. The rest of the reader follows the project's licence (README).
