"""A PyQt6 window that shows the embedded reader (embed.html) and hears its events.

    python3 docs/embed/pyqt_example.py [BASE_URL] [REFERENCE]
    python3 docs/embed/pyqt_example.py https://collated-tipitaka.net "MN 22"

Double click a word of the text: the reader sends it to this window, which shows it in its own
label (an application would look it up in its dictionary, or ask the site's /dpd/entry?q=).
The contract (address, API, events) is docs/embed/EMBED.md.
"""

import json
import sys

from PyQt6.QtCore import QFile, QIODevice, QObject, QUrl, QUrlQuery, pyqtSlot
from PyQt6.QtGui import QDesktopServices
from PyQt6.QtWebChannel import QWebChannel
from PyQt6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineScript
from PyQt6.QtWebEngineWidgets import QWebEngineView
from PyQt6.QtWidgets import (QApplication, QHBoxLayout, QLabel, QLineEdit, QPushButton,
                             QVBoxLayout, QWidget)


class Host(QObject):
    """The object the page calls: event(type, json) for each event of the reader."""

    def __init__(self, on_event):
        super().__init__()
        self.on_event = on_event

    @pyqtSlot(str, str)
    def event(self, kind, data):
        self.on_event(kind, json.loads(data or "{}"))


class ReaderPage(QWebEnginePage):
    """Keeps the reader in the view; any other address (the link to the whole site, a scan's
    source) opens in the system's browser."""

    def __init__(self, profile, base, parent=None):
        super().__init__(profile, parent)
        self.base = base

    def acceptNavigationRequest(self, url, nav_type, is_main_frame):
        if is_main_frame and not url.toString().startswith(self.base + "/embed.html"):
            QDesktopServices.openUrl(url)
            return False
        return super().acceptNavigationRequest(url, nav_type, is_main_frame)

    def createWindow(self, _type):
        # target="_blank": a page that only passes its address on to the system's browser
        page = QWebEnginePage(self.profile(), self)
        page.urlChanged.connect(lambda url: (QDesktopServices.openUrl(url), page.deleteLater()))
        return page


def channel_script():
    """qwebchannel.js, from Qt's own resources, put into the page before its scripts run."""
    file = QFile(":/qtwebchannel/qwebchannel.js")
    if not file.open(QIODevice.OpenModeFlag.ReadOnly):
        raise RuntimeError("qwebchannel.js not found in Qt's resources")
    script = QWebEngineScript()
    script.setName("qwebchannel")
    script.setSourceCode(bytes(file.readAll()).decode("utf-8"))
    script.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
    script.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
    script.setRunsOnSubFrames(False)
    return script


class ReaderWindow(QWidget):
    def __init__(self, base, reference, language="en"):
        super().__init__()
        self.base = base.rstrip("/")
        self.setWindowTitle("Embedded reader")

        # a profile of its own, kept on disk: the reader's settings and the browser cache
        # outlast the application
        # (its parent the application: a profile must outlive the pages that use it)
        self.profile = QWebEngineProfile("tipitaka-embed", QApplication.instance())
        self.profile.scripts().insert(channel_script())

        self.view = QWebEngineView(self)
        self.view.setPage(ReaderPage(self.profile, self.base, self.view))
        self.host = Host(self.on_event)
        self.channel = QWebChannel(self.view.page())
        self.channel.registerObject("tipitakaHost", self.host)
        self.view.page().setWebChannel(self.channel)

        self.box = QLineEdit(reference)
        go = QPushButton("Open")
        go.clicked.connect(lambda: self.open(self.box.text()))
        self.box.returnPressed.connect(lambda: self.open(self.box.text()))
        self.status = QLabel("")

        bar = QHBoxLayout()
        bar.addWidget(self.box)
        bar.addWidget(go)
        layout = QVBoxLayout(self)
        layout.addLayout(bar)
        layout.addWidget(self.view, 1)
        layout.addWidget(self.status)

        url = QUrl(self.base + "/embed.html")
        query = QUrlQuery()
        query.addQueryItem("ref", reference)
        query.addQueryItem("lang", language)
        url.setQuery(query)
        self.view.load(url)

    def open(self, reference):
        """Another text, without reloading the page."""
        self.view.page().runJavaScript(f"tipitakaEmbed.open({json.dumps(reference)})")

    def on_event(self, kind, data):
        if kind == "word":
            self.status.setText(f"word: {data['word']}  ({data['roman']}, {data['fileId']}:{data['line']})")
        elif kind == "loaded":
            self.status.setText(f"opened {data.get('ref') or data['fileId']}")
        elif kind == "not-found":
            self.status.setText(f"not found: {data.get('ref')} ({data['code']})")
        print(kind, data, flush=True)


if __name__ == "__main__":
    app = QApplication(sys.argv)
    window = ReaderWindow(sys.argv[1] if len(sys.argv) > 1 else "https://collated-tipitaka.net",
                          sys.argv[2] if len(sys.argv) > 2 else "MN 22")
    window.resize(1000, 800)
    window.show()
    sys.exit(app.exec())
