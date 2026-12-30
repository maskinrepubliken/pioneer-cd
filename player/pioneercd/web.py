"""The screen as a web page, and the player's side of it.

The browser on the touch screen opens http://127.0.0.1:8080/ (web/index.html
and its script and style). The page listens to /api/events, where the
player's state comes as JSON whenever it changes, and posts what is touched
to /api/do. The library's lists come from /api/library/…, pictures from
/cover/…. The Jellyfin key never leaves the player: the page asks the
player, and the player asks Jellyfin.

Only this machine can reach it, unless [web] host in the config says otherwise.
"""
import json
import os
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

WEB = os.path.join(os.path.dirname(__file__), "web")
FILES = {"/": ("index.html", "text/html; charset=utf-8"), "/app.js": ("app.js", "text/javascript; charset=utf-8"),
         "/style.css": ("style.css", "text/css; charset=utf-8")}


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
            path, query = url.path, urllib.parse.parse_qs(url.query)
            parts = [urllib.parse.unquote(p) for p in path.strip("/").split("/")]
            try:
                if path in FILES:
                    name, kind = FILES[path]
                    with open(os.path.join(WEB, name), "rb") as f:
                        self.send(200, f.read(), kind)
                elif path == "/api/events":
                    self.events()
                elif parts[:2] == ["api", "library"] and len(parts) in (3, 4):
                    self.send(200, app.library(*parts[2:]))
                elif parts[0] == "cover" and len(parts) == 3:
                    found = app.cover(parts[1], parts[2], int(query.get("w", ["480"])[0]))
                    if found:
                        self.send(200, found[0], found[1], cache="max-age=3600")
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
                action = body.pop("action")
                if self.path != "/api/do":
                    raise ValueError(self.path)
                with app.lock:
                    app.do(action, body, time.monotonic())
                self.send(200, {})
            except Exception as e:
                print("web:", self.path, repr(e), flush=True)
                self.send(400, {"error": str(e)})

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
    server = ThreadingHTTPServer((host, port), handler(app))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server
