"""The screen without the hardware: python3 -m pioneercd.demo [port]

Runs the real player and web page with a made-up mpv, volume, phone, disc
and library, on any computer: open http://127.0.0.1:8080/ in a browser
800×480 big. For working on the page, and for seeing it before building.
"""
import hashlib
import io
import os
import sys
import tempfile
import time

from . import disk, system, web, wifi
from .app import App, Settings


class Mpv:
    """Plays nothing, but keeps time as mpv would."""

    def __init__(self):
        self.props = {"idle-active": True}
        self.urls, self.since = [], 0

    def command(self, *args):
        if args[0] == "seek":
            total = self.props.get("duration") or 0
            now = self.props.get("time-pos") or 0
            self.props["time-pos"] = {"absolute-percent": args[1] * total / 100, "relative": now + args[1]}.get(args[2], args[1])

    def set(self, name, value):
        self.props[name] = value

    def play(self, urls, start=0, headers=()):
        self.urls = urls
        self.props.update({"idle-active": False, "pause": False, "playlist-pos": start, "time-pos": 0,
                           "duration": 0 if len(urls) == 1 else 215, "media-title": ""})

    def load(self, url, start=0.0):
        self.props.update({"idle-active": False, "pause": False, "time-pos": start, "duration": 2400})

    def toggle(self):
        self.props["pause"] = not self.props.get("pause")

    def step(self, delta):
        self.props["playlist-pos"] = (self.props.get("playlist-pos", 0) + delta) % max(1, len(self.urls))
        self.props["time-pos"] = 0

    def stop(self):
        self.props.update({"idle-active": True})

    def tick(self, seconds):
        if not self.props.get("idle-active") and not self.props.get("pause"):
            self.props["time-pos"] = (self.props.get("time-pos") or 0) + seconds


class Volume:
    def __init__(self, level):
        self.level, self.muted, self.boost, self.fade = level, False, 0, 0

    def apply(self):
        pass

    def set(self, level, cap):
        self.level, self.muted = max(0, min(cap, level)), False

    def toggle_mute(self):
        self.muted = not self.muted


def picture(name):
    """A cover of the name's own colour, as SVG."""
    hue = int(hashlib.md5(name.encode()).hexdigest()[:4], 16) % 360
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" '
           f'fill="hsl({hue} 45% 45%)"/><circle cx="50" cy="50" r="30" fill="hsl({hue} 50% 70%)"/>'
           f'<circle cx="50" cy="50" r="6" fill="hsl({hue} 45% 30%)"/></svg>')
    return svg.encode(), "image/svg+xml"


ALBUMS = [(f"{n} Songs", "Various", 2000 + n) for n in (4, 99)] + [(f"{c}{c.lower()} album", "Testartist", 1990) for c in "CEFIJKNOQSTUWXYZÅÖ"] + [("Abbey Road", "The Beatles", 1969), ("Blue", "Joni Mitchell", 1971), ("Bicycle Beat", "Bicycle Beat", 2009),
          ("Dummy", "Portishead", 1994), ("Grace", "Jeff Buckley", 1994), ("Hejira", "Joni Mitchell", 1976),
          ("Led Zeppelin IV", "Led Zeppelin", 1971), ("Moon Safari", "Air", 1998), ("Pink Moon", "Nick Drake", 1972),
          ("Rumours", "Fleetwood Mac", 1977), ("Vespertine", "Björk", 2001), ("Äppelknyckarjazz", "Movits!", 2008)]
SONGS = ["Come Together", "Something", "Maxwell's Silver Hammer", "Oh! Darling", "Octopus's Garden",
         "I Want You (She's So Heavy)", "Here Comes the Sun", "Because"]


class Jellyfin:
    """A small made-up library."""
    auth = ""

    def _albums(self):
        return [{"Id": f"a{i}", "Name": n, "AlbumArtist": a, "ProductionYear": y, "ImageTags": {"Primary": "x"}}
                for i, (n, a, y) in enumerate(sorted(ALBUMS, key=lambda x: x[0].lower()))]

    def albums(self, artist=None):
        return [a for a in self._albums() if not artist or a["AlbumArtist"] == artist]

    recently_added = lambda self: self._albums()[::-1]
    # A long list, as a real library has: two thousand made-up names beside the real ones.
    artists = lambda self: [{"Id": a, "Name": a} for a in sorted({a for _, a, _ in ALBUMS} | {
        f"{chr(65 + i % 26)}{'aeiouy'[i % 6]}{'lmnrst'[i // 6 % 6]}{'aeo'[i // 36 % 3]} {i}" for i in range(2000)})]
    playlists = lambda self: [{"Id": "p1", "Name": "Söndagsmorgon"}, {"Id": "p2", "Name": "Verkstaden"}]

    def tracks(self, item):
        album = next((a for a in self._albums() if a["Id"] == item["Id"]), self._albums()[0])
        return [{"Id": f"{album['Id']}t{i}", "Name": s, "IndexNumber": i + 1, "AlbumArtist": album["AlbumArtist"],
                 "Album": album["Name"], "AlbumId": album["Id"], "AlbumPrimaryImageTag": "x", "RunTimeTicks": (180 + 17 * i) * 10_000_000}
                for i, s in enumerate(SONGS)]

    most_played = recently_played = lambda self: self.tracks({"Id": "a0"})
    # for a sync to a disk: everything, and a track's file (a thousand bytes of nothing)
    all_albums = lambda self: self._albums()
    all_tracks = lambda self, told=None: [{**t, "MediaSources": [{"Container": "mp3", "Size": 1000}]}
                                          for a in self._albums() for t in self.tracks(a)]
    open = lambda self, track: io.BytesIO(bytes(1000))
    reachable = lambda self: True
    url = "http://100.123.142.8:8096"
    artist_tracks = lambda self, artist: [t for a in self.albums(artist) for t in self.tracks(a)]
    image = lambda self, item, width=480: picture(item)
    stream_url = lambda self, track: track["Id"]
    mark_played = lambda self, track: None


class Phone:
    name = "Pioneer CD"
    state = {}
    visible = poll = control = rename = power = lambda self, *a: {}
    online = staticmethod(lambda: True)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    state = tempfile.mkdtemp(prefix="pioneer-demo-")
    mpv = Mpv()
    app = App({}, mpv, Volume(28), Settings(f"{state}/settings.json"), Phone())
    app.jf = Jellyfin()
    app.fetch_radio = lambda: app.radio_info.update({132: {"now": ("Ekot", "12:30–12:55"), "next": ("Vetandets värld", "12:55")},
                                                     164: {"now": ("P3 Musik", "12:00–14:00")}})
    app.cover = lambda kind, item, width=480: picture(f"{kind}{item}")
    app.cache_dir = f"{state}/cache"
    app.server = True
    app.addresses = {"lan": "192.168.1.191", "tailscale": {"address": "100.125.228.15", "on": True}}
    # A folder stands in for the disk: synced or not, as on the Pi.
    app.disk = disk.Disk(f"{state}/disk", app.jf, app.cover, app.before_sync)
    app.disk.extra = app.ripper.local_albums
    os.makedirs(app.disk.path)
    app.disc = "audio"
    app.cd_album = {"discid": "demo", "title": "Bicycle Beat", "artist": "Bicycle Beat", "year": "2009",
                    "musicbrainz_release": None, "tracks": [
                        {"number": i + 1, "title": t, "artist": "", "start": i * 240.0, "seconds": 240.0}
                        for i, t in enumerate(["Finns det hip så finns det hopp", "Ärliga Åsas Öppna Ängar", "Balkanhunden",
                                               "Swing Easy", "Funky Nassau", "Mahalageasca", "Lajka"])]}
    nets = [{"ssid": "Makerspace", "signal": 72, "secure": True, "saved": True, "active": True},
            {"ssid": "Småhusbyn", "signal": 48, "secure": True, "saved": True, "active": False},
            {"ssid": "Grannens nät", "signal": 60, "secure": True, "saved": False, "active": False},
            {"ssid": "Kaféet", "signal": 30, "secure": False, "saved": False, "active": False}]
    wifi.networks = lambda rescan=True: nets
    wifi.connect = lambda ssid, password=None: password != "fel-fel-fel"
    wifi.auto = lambda: (nets, None)
    wifi.leave = lambda: [n.update(active=False) for n in nets] and True
    wifi.online = lambda: True
    wifi.rescan = lambda: None
    box = {"commit": "a1b2c3d", "date": "2026-12-30", "subject": "feat(screen): Inställningar, System", "behind": 0,
           "fetched": None, "updating": False, "last": None}
    system.status = lambda fetch=False: {**box, "behind": 2 if fetch else box["behind"], "fetched": True if fetch else None}
    system.update = system.restart_screen = system.reboot = lambda: True
    web.serve(app, "127.0.0.1", port)
    print(f"http://127.0.0.1:{port}/", flush=True)
    while True:
        with app.lock:
            mpv.tick(0.1)
            app.tick(time.monotonic())
        time.sleep(0.1)


if __name__ == "__main__":
    main()
