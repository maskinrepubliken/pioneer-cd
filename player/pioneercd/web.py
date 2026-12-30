"""The screen as a web page, and the player's side of it.

The browser on the touch screen opens http://127.0.0.1:8080/ (web/index.html
and its script, style and typefaces). The page listens to /api/events, where the
player's state comes as JSON whenever it changes, and posts what is touched
to /api/do. The library's lists come from /api/library/…, pictures from
/cover/…, the Wi-Fi networks from /api/wifi, which also joins one, and the box's
version from /api/system, which also updates and restarts it. The Jellyfin key never leaves the player: the page asks the
player, and the player asks Jellyfin.

Only this machine can reach it, unless [web] host in the config says otherwise.
"""
import json
import os
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import system, wifi

WEB = os.path.join(os.path.dirname(__file__), "web")
KINDS = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8"}


def page_file(path):
    """A file of the page's, by its address: (bytes, content type), or None. Nothing outside web/."""
    name = os.path.normpath(os.path.join(WEB, "index.html" if path == "/" else path.lstrip("/")))
    kind = KINDS.get(os.path.splitext(name)[1])
    if not kind or not name.startswith(WEB + os.sep) or not os.path.isfile(name):
        return None
    with open(name, "rb") as f:
        return f.read(), kind


def handler(app):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def send(self, code, body, kind="application/json", cache="no-store"):
            if not isinstance(body, bytes):
                body = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", cache)
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            url = urllib.parse.urlsplit(self.path)
            path, query = url.path, urllib.parse.parse_qs(url.query, keep_blank_values=True)     # ?rescan has no value
            parts = [urllib.parse.unquote(p) for p in path.strip("/").split("/")]
            try:
                found = page_file(urllib.parse.unquote(path))
                if found:
                    self.send(200, *found)
                elif path == "/api/events":
                    self.events()
                elif path == "/api/system":
                    self.send(200, system.status(fetch="check" in query))
                elif path == "/api/wifi":
                    self.send(200, {"networks": wifi.networks(rescan="rescan" in query)})
                elif parts[:2] == ["api", "library"] and len(parts) in (3, 4):
                    self.send(200, app.library(*parts[2:]))
                elif parts[0] == "cover" and len(parts) == 3:
                    found = app.cover(parts[1], parts[2], int(query.get("w", ["480"])[0]))
                    if found:
                        self.send(200, found[0], found[1], cache="max-age=86400")
                    else:
                        self.send(404, {"error": "ingen bild"})
                else:
                    self.send(404, {"error": "finns inte"})
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception as e:      # Jellyfin not answering, mostly: the page says so
                print("web:", self.path, repr(e), flush=True)
                self.send(502, {"error": "Servern svarar inte"})

        def do_POST(self):
            try:
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
                if self.path == "/api/wifi":        # slow, and nothing of the player's: without the lock
                    with app.lock:
                        app.do("touch", {}, time.monotonic())
                    if body.get("auto"):            # the Wifi page was opened: look, and join a known network
                        found, joined = wifi.auto()
                        self.send(200, {"networks": found, "joined": joined})
                        return
                    if body.get("leave"):           # the joined network's row was held: off it, to try without
                        self.send(200, {"ok": wifi.leave()})
                        return
                    self.send(200, {"ok": wifi.connect(str(body["ssid"]), body.get("password") or None)})
                    return
                if self.path == "/api/system":      # the box itself: update, restart
                    what = {"update": system.update, "screen": system.restart_screen, "reboot": system.reboot}[body["action"]]
                    self.send(200, {"ok": what()})
                    return
                if self.path == "/api/play":        # an album, a playlist or an artist, straight from a list
                    kind, _, item = str(body["path"]).partition("/")
                    if kind not in ("album", "playlist", "artist") or not item:
                        raise ValueError(kind)
                    with app.lock:
                        app.do("touch", {}, time.monotonic())
                    app.play_item(kind, item, bool(body.get("shuffle")), str(body.get("title") or ""), str(body.get("via") or ""))
                    self.send(200, {})
                    return
                action = body.pop("action")
                if self.path != "/api/do":
                    raise ValueError(self.path)
                with app.lock:
                    app.do(action, body, time.monotonic())
                self.send(200, {})
            except Exception as e:
                # The kind of error only: what was sent may hold a password.
                print("web:", self.path, type(e).__name__, flush=True)
                self.send(400, {"error": type(e).__name__})

        def events(self):
            """Server-sent events: the state now, and again whenever it has changed."""
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            last, sent = None, 0
            while True:
                with app.lock:
                    state = json.dumps(app.state(time.monotonic()), ensure_ascii=False)
                now = time.monotonic()
                if state != last:
                    self.wfile.write(f"data: {state}\n\n".encode())
                    last, sent = state, now
                elif now - sent > 15:
                    self.wfile.write(b": still here\n\n")
                    sent = now
                self.wfile.flush()
                time.sleep(0.2)

    return Handler


def serve(app, host="127.0.0.1", port=8080):
    """The page and its doings on port; the same again on the port after it, which
    the page asks only for pictures (see app.js: they must not hold up the rest)."""
    def listen(address, p):
        server = ThreadingHTTPServer((address, p), handler(app))
        server.daemon_threads = True
        threading.Thread(target=server.serve_forever, daemon=True).start()

    def later(address, p):
        """An address that is not there yet (Tailscale's, before Tailscale is up): tried until it is."""
        while True:
            time.sleep(10)
            try:
                return listen(address, p)
            except OSError:
                pass

    # host: one address, or several (the Pi itself and, say, its Tailscale address).
    for n, address in enumerate([host] if isinstance(host, str) else host):
        for p in (port, port + 1):
            try:
                listen(address, p)
            except OSError as e:
                if n == 0:
                    raise           # the screen's own: without it there is no player
                print("web:", address, repr(e), "- trying again", flush=True)
                threading.Thread(target=later, args=(address, p), daemon=True).start()
