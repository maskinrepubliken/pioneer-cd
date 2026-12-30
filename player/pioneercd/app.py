"""The player behind the touch screen: what plays, and what a touch does.

The screen is a web page (web/, served by web.py) that shows state() and
sends what is touched to do(). One source plays at a time: the radio, the
library (Jellyfin) and the CD through mpv, a phone over Bluetooth through
BlueALSA. After a while without a touch the screen goes dark, or, while
something plays, rests: dim, with the cover and the player's name. The first
touch only lights it again.
"""
import collections
import datetime
import json
import math
import os
import random
import subprocess
import threading
import time

from . import cd, disk, jellyfin, radio, rip, wifi

TIMER_MINUTES = [0, 10, 20, 30, 50, 60]   # Sovtimer's steps; 0 is off
SLEEP_SECONDS = [12, 36, 60, 120, 300, 600, 900, 1800, 3600, 0]   # the steps for when the screen goes dark by itself; 0 is never
FADE_SECONDS = 30                         # the timer's last half minute fades out
FADE_DB = 40
EMPTY_SECONDS = 3                         # how long the tray is shut empty to count as the disc taken out
WAIT_SECONDS = 0.6                        # silent this long while playing, and the screen says Läser or Laddar
REST_PERCENT = 40                         # the screen's light while it rests, of what it is set to
REST_GRACE = 30                           # resting, and nothing has played for this long: the screen goes dark
PAIRING_SECONDS = 90                      # how long Blåtand stays visible after the screen last asked for it


LIST_SECONDS = 600                        # a kept list of the library's is asked for anew when older than this
LIST_SECONDS_QUICK = 60                   # the suggestions, which change as things are played


def safe_name(name):
    """A name for a file from what the screen sent: letters, digits and a few signs."""
    return "".join(c if c.isalnum() or c in "-_/" else "_" for c in str(name)).replace("..", "_")[:120]


def picture_kind(data):
    """The content type of a picture, by how it begins."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    return "image/svg+xml" if b"<svg" in data[:300] else "application/octet-stream"


def clock(seconds):
    seconds = int(seconds or 0)
    return f"{seconds // 60}:{seconds % 60:02d}"


# ---------------------------------------------------------------- settings

class Settings:
    """What the config's [player] table sets (see config.example.toml). The volume,
    the screen's brightness, which way up it is, when it sleeps, what the home
    page shows and the Bluetooth name are also set on the screen (Inställningar), and
    what is set there is kept between boots in a state file."""
    DEFAULTS = {"theme": "paper", "volume": 28, "volume_cap": 100, "brightness": 100, "sleep_minutes": 10,
                "bluetooth_boost": 8, "flipped": 0, "mono": 0,
                "bluetooth_name": "Pioneer CD",
                "sleep_seconds": -1,        # set on the screen; until then, the config's sleep_minutes
                "show_cd": 1, "show_radio": 1, "show_bluetooth": 1, "show_library": 1}
    SOURCES = ("cd", "radio", "bluetooth", "library")       # what the home page can show or leave out
    KEPT = ("volume", "brightness", "flipped", "sleep_seconds", "bluetooth_name", "theme", "mono") + tuple("show_" + s for s in SOURCES)

    def __init__(self, path, config=None):
        self.path = path
        self.values = {**self.DEFAULTS, **(config or {})}
        try:
            with open(path) as f:
                kept = json.load(f)
            # What is kept is of the kind its default is: numbers, and the Bluetooth name.
            self.values.update({k: type(self.DEFAULTS[k])(kept[k]) for k in self.KEPT if k in kept})
        except (OSError, ValueError, TypeError):
            pass

    def __getitem__(self, name):
        if name == "sleep_seconds" and self.values[name] < 0:
            return round(self.values["sleep_minutes"] * 60)
        return self.values[name]

    def set(self, name, value):
        self.values[name] = value
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        # Written beside and renamed over, and synced: a power cut leaves the old file, not an empty one.
        tmp = self.path + ".tmp"
        with open(tmp, "w") as f:
            json.dump({k: self.values[k] for k in self.KEPT}, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.path)


class Volume:
    """The volume as on a TV: a number from 0 to 100, one step a press.

    It sets "Pioneer", the softvol control in system/asound.conf (on whichever card that file names), to
    27·log10(n/100) dB: 28 is -15 dB, the level that sounded right through
    the Lepai with its knob where it is, 50 is -8 dB and 100 is full. The
    card's own control stays at full.
    """
    CONTROL = "Pioneer"

    def __init__(self, level):
        self.level = level
        self.muted = False
        self.boost = 0          # dB on top, for a source that comes in quieter (Bluetooth)
        self.fade = 0           # dB off, while the sleep timer fades out
        # amixer with no card named asks the default one: the card in /etc/asound.conf.
        run = lambda *a: subprocess.run(["amixer", "-q", *a], capture_output=True)
        run("sset", "Speaker", "100%", "unmute")        # a USB card's own control: full
        run("sset", "PCM", "--", "0dB", "unmute")       # the Pi's headphone jack: 0 dB, above which it distorts
        if run("sget", self.CONTROL).returncode:
            # softvol makes its control the first time something plays: a second of silence.
            try:
                subprocess.run(["aplay", "-q", "-d", "1", "-f", "cd", "/dev/zero"], capture_output=True, timeout=5)
            except subprocess.TimeoutExpired:       # a card that stalls must not keep the player from starting
                print("volume: aplay did not finish", flush=True)
        self.apply()

    @staticmethod
    def db(level):
        return max(-60.0, 27 * math.log10(level / 100)) if level > 0 else -60.0

    def apply(self):
        db = -60.0 if self.muted else max(-60.0, min(0.0, self.db(self.level) + self.boost) - self.fade)
        subprocess.run(["amixer", "-q", "sset", self.CONTROL, "--", f"{db:.1f}dB"],
                       capture_output=True)

    def set(self, level, cap):
        self.level = max(0, min(cap, level))
        self.muted = False
        self.apply()

    def toggle_mute(self):
        self.muted = not self.muted
        self.apply()


# ---------------------------------------------------------------- the app


class App:
    def __init__(self, config, mpv, volume, settings, bt=None, screen=None):
        self.mpv, self.volume, self.settings, self.bt, self.screen = mpv, volume, settings, bt, screen
        self.lock = threading.RLock()   # held by the main loop's tick() and by the web server's calls
        self.bt_polled = 0
        self.bt_shown = False       # whether the adapter is visible and pairable
        self.bt_was_playing = False
        self.bt_tethered = -1e9     # when the phone's internet was last asked for
        self.pairing_until = 0      # the Blåtand screen is open: visible until then
        self.disc = None            # "audio" or "data" while a disc is in, from cd.watch()
        self.cd_album = None        # the disc's tracks and names, once read
        self.cd_error = False       # the disc could not be read
        self.disc_first = True      # the first word from cd.watch() is the disc in at start, not put in
        self.disc_put_in = None     # a disc just put in and read, for tick() to act on
        self.disc_emptied = False   # the tray was shut with no disc since the last disc
        self.empty_since = None
        self.waiting_since = None   # since when mpv waits for the disc or the network
        self.disc_out = False       # the disc was taken out, for tick() to act on
        self.last_disc = None       # the id of the disc put in last
        self.state_dir = os.path.dirname(settings.path)
        jf = config.get("jellyfin", {})
        self.jf = jellyfin.Jellyfin(jf["url"], jf["api_key"], jf.get("user", "")) if jf.get("api_key") else None
        chans = config.get("radio", {}).get("channels")
        self.channels = chans or radio.CHANNELS
        start = config.get("radio", {}).get("start", radio.START)
        self.channel = next((i for i, ch in enumerate(self.channels) if ch["name"] == start), 0)
        self.playing = None         # "radio", "jellyfin", "cd" or None: what mpv plays
        self.queue = []
        self.queue_title = self.queue_via = ""
        self.counted = set()        # queue positions already counted as played in Jellyfin
        self.lists = collections.OrderedDict()   # the library's track lists the screen last asked for, to play from
        self.online = True          # whether there is a way out to the internet, as last looked
        self.server = False         # whether Jellyfin answers, as last asked (watch_server)
        self.addresses = {"lan": None, "tailscale": None}     # ours, as last looked (watch_server)
        self.net_checked = self.net_scanned = 0
        self.joining = False        # a saved network is being looked for and joined (join_known)
        self.waiting_plays = os.path.join(self.state_dir, "plays-waiting.jsonl")   # counted with no server, to send
        self.disk_told = (0, None)  # when the disk was last summed up for the screen, and the sum
        self.kept = {}              # the library's lists as fetched: key -> {"at", "page", "tracks"}
        self.fetching = set()       # the lists being asked for anew in the background
        self.cache_dir = os.path.join(self.state_dir, "cache")
        self.radio_info = {}
        self.radio_fetched = None
        self.show = 0               # goes up when the screen should turn to Spelas nu by itself
        self.now = time.monotonic()
        self.shuffled, self.unshuffled, self.repeat = False, [], "no"
        self.timer_end = None
        self.inbox = os.path.join(self.state_dir, "inkorg.jsonl")
        self.likes = set()          # what is in the inbox already
        try:
            with open(self.inbox) as f:
                self.likes = {self._like_key(json.loads(line)) for line in f if line.strip()}
        except (OSError, ValueError):
            pass
        self.last_press = time.monotonic()
        self.asleep = False
        self.resting = False        # nothing touched for a while, but it plays: the dim screen with the cover
        self.silent_since = None    # resting, since when nothing has played
        self.bt_power()
        self.sound_out()
        self.cd_toc = None          # the disc's table of contents, as read: kept with a saved disc
        self.ripper = rip.Ripper(self.state_dir, config.get("upload"), self.jf,
                                 playing=lambda: self.playing == "cd" and not self.mpv.props.get("idle-active")
                                 and not self.mpv.props.get("pause"),
                                 disc_id=lambda: self.cd_album["discid"] if self.disc == "audio" and self.cd_album else None)
        # The library on a disk of our own, for where there is no network (disk.py).
        self.disk = disk.Disk(config.get("disk", {}).get("path", "/mnt/pickup/pioneer-pickup"), self.jf,
                              self.cover, self.before_sync)
        self.disk.extra = self.ripper.local_albums

    # ------------------------------------------------------------ what the screen shows
    def source(self):
        """What Spelas nu is about: "bluetooth", "radio", "jellyfin", "cd" or None."""
        if self.bt_playing():
            return "bluetooth"
        if not self.mpv.props.get("idle-active"):
            return self.playing
        if self.playing == "radio":         # stopped: still there, to start again
            return "radio"
        if self.bt and self.bt.state.get("title"):
            return "bluetooth"              # a phone, paused
        return None

    def state(self, now):
        """All the screen shows, as plain data. The web page draws it and is sent it anew when it changes."""
        cap = self.settings["volume_cap"]
        album = self.cd_album
        disc = None
        if self.disc == "audio" and self.on("cd"):
            disc = {"error": self.cd_error, "reading": not album and not self.cd_error}
            if album:
                playing = self.source() == "cd"
                disc.update(title=album["title"], artist=album["artist"], year=album["year"],
                            cover=f"/cover/cd/{album['discid']}", track=self.cd_track()[0] if playing else None,
                            saving=self.ripper.state_of(album["discid"]),
                            tracks=[{"number": t["number"], "title": t["title"], "time": clock(t["seconds"])}
                                    for t in album["tracks"]])
        st = self.bt.state if self.bt else {}
        return {
            "asleep": self.asleep, "resting": self.resting, "show": self.show, "online": self.online, "theme": self.settings["theme"],
            "volume": {"level": self.volume.level, "muted": self.volume.muted, "cap": cap},
            "brightness": self.settings["brightness"], "flipped": bool(self.settings["flipped"]), "mono": bool(self.settings["mono"]),
            "sleep_seconds": self.settings["sleep_seconds"],
            "shown": {s: bool(self.settings["show_" + s]) for s in Settings.SOURCES},
            "playing": self.playing_state(now),
            "options": {"shuffle": self.shuffled, "repeat": self.repeat,
                        "timer": max(1, math.ceil((self.timer_end - now) / 60)) if self.timer_end else 0},
            "radio": {"channel": self.channel if self.source() == "radio" else None,
                      "channels": [{"name": ch["name"], "cover": f"/cover/radio/{i}" if "id" in ch else None,
                                    "now": self.radio_info.get(ch.get("id"), {}).get("now", ("", ""))[0]}
                                   for i, ch in enumerate(self.channels)]},
            "cd": disc, "drive": self.disc if self.on("cd") else None,
            # The library can be had from the disk, or from the server when it answers.
            "library": self.disk.ready() or bool(self.jf and self.server), "server": self.server,
            # For the Wifi page: where the server is asked for, and our own addresses.
            "addresses": {**self.addresses, "server": self.jf.url.split("//")[-1].split(":")[0] if self.jf else ""},
            "disk": self.disk_summary(now), "sync": self.sync_state(),
            "bluetooth": {"available": bool(self.bt), "name": self.settings["bluetooth_name"],
                          "device": st.get("device"), "pairing": self.bt_shown},
        }

    def disk_summary(self, now):
        """The disk, summed up for the screen: every other second, as it counts thousands of files."""
        if now - self.disk_told[0] > 2 or self.disk_told[1] is None:
            self.disk_told = (now, self.disk.summary())
        return self.disk_told[1]

    def sync_state(self):
        """How a sync goes, and what waits to be sent: plays counted and discs saved with no server."""
        try:
            with open(self.waiting_plays) as f:
                plays = sum(1 for line in f if line.strip())
        except OSError:
            plays = 0
        return {**self.disk.status, "plays": plays, "discs": len(self.ripper.waiting())}

    def playing_state(self, now):
        """Spelas nu: None when nothing plays."""
        source, p = self.source(), self.mpv.props
        waiting = bool(self.waiting_since and now - self.waiting_since > WAIT_SECONDS)
        if source == "bluetooth":
            st = self.bt.state
            playing = st.get("status") == "playing" or bool(st.get("streaming"))
            return {"source": "bluetooth", "label": st.get("device", ""), "cover": None,
                    "title": st.get("title") or (f"Spelar från {st.get('device')}" if playing else "Ansluten"),
                    "subtitle": st.get("artist") or ("" if st.get("title") else
                                                     ("Telefonen visar inte vad." if playing else "Spela något på telefonen.")),
                    "position": round(st.get("position") or 0), "duration": round(st.get("duration") or 0),
                    "paused": not playing, "liked": self.liked(), "can": ["step"]}
        if source == "radio":
            ch = self.channels[self.channel]
            name, line = ch["name"], ""
            if "id" in ch:                  # Sveriges Radio: the programme, now and next
                info = self.radio_info.get(ch["id"], {})
                title, when = info.get("now", (name, ""))
                if info.get("next"):
                    line = f"{info['next'][1]} {info['next'][0]}"
            else:                           # another station: the song its stream names
                song = p.get("media-title") or ""
                named = song and song not in (ch["url"], ch["url"].rsplit("/", 1)[-1])   # before that, the file
                title, when = (song if named else name), ""
            return {"source": "radio", "label": name, "title": title, "subtitle": when, "line": "", "next": line,
                    "cover": f"/cover/radio/{self.channel}" if "id" in ch else None, "position": 0, "duration": 0,
                    "paused": bool(p.get("idle-active")), "waiting": waiting, "liked": self.liked(),
                    "live": True, "can": ["step"]}
        if source == "jellyfin":
            i = p.get("playlist-pos")
            if not self.queue or i is None or i < 0:
                return None
            t = self.queue[min(i, len(self.queue) - 1)]
            return {"source": "library", "label": f"{i + 1} av {len(self.queue)}", "title": t.get("Name", ""),
                    "subtitle": jellyfin.artist(t), "line": t.get("Album") or "", "list": self.queue_title, "via": self.queue_via,
                    "cover": f"/cover/library/{t.get('AlbumId') or t['Id']}",
                    "position": round(p.get("time-pos") or 0), "duration": round(p.get("duration") or jellyfin.seconds(t)),
                    "paused": bool(p.get("pause")), "waiting": waiting, "liked": self.liked(),
                    "queue": [{"title": n.get("Name", ""), "by": jellyfin.artist(n)} for n in self.queue[i + 1:i + 4]],
                    "can": ["step", "seek", "shuffle", "repeat"]}
        if source == "cd" and self.cd_album:
            album = self.cd_album
            i, t = self.cd_track()
            return {"source": "cd", "label": f"{i + 1} av {len(album['tracks'])}", "title": t["title"],
                    "subtitle": t["artist"] or album["artist"], "line": album["title"],
                    "cover": f"/cover/cd/{album['discid']}",
                    "position": max(0, round((p.get("time-pos") or 0) - t["start"])), "duration": round(t["seconds"]),
                    "paused": bool(p.get("pause")), "waiting": waiting, "liked": self.liked(),
                    "queue": [{"title": n["title"], "by": n["artist"]} for n in album["tracks"][i + 1:i + 4]],
                    "can": ["step", "seek", "repeat"]}
        return None

    # ------------------------------------------------------------ what a touch does
    def do(self, action, args, now):
        """One touch on the screen: {"action": "radio", "index": 3} and the like.
        Asleep or resting, any touch only lights the screen."""
        self.now = now
        if self.asleep or self.resting:
            self.wake(now)
            return
        self.last_press = now
        if action.startswith("_") or not hasattr(self, "do_" + action):
            raise ValueError(f"okänd handling: {action}")
        needs = {"radio": "radio", "cd": "cd", "eject": "cd", "save": "cd", "play": "library", "pairing": "bluetooth"}.get(action)
        if needs and not self.on(needs):
            raise ValueError(f"avstängd: {needs}")
        getattr(self, "do_" + action)(**args)

    def do_touch(self):
        pass                                # the screen was touched somewhere: it stays lit

    def do_toggle(self):
        """Play and pause. The radio is live and never pauses: it stops, and starts where the broadcast is."""
        source = self.source()
        if source == "bluetooth":
            self.bt_control("Pause" if self.bt_playing() else "Play")
        elif source == "radio":
            if self.mpv.props.get("idle-active"):
                self.play_radio(self.channel)
            else:
                self.mpv.stop()
        elif source:
            self.mpv.toggle()

    def do_step(self, delta):
        """The track, or the channel, after (1) or before (-1)."""
        delta = 1 if int(delta) > 0 else -1
        source = self.source()
        if source == "bluetooth":
            self.bt_control("Next" if delta > 0 else "Previous")
        elif source == "radio":
            self.play_radio((self.channel + delta) % len(self.channels))
        elif source == "cd":
            self.cd_seek(self.cd_track()[0] + delta)
        elif source == "jellyfin":
            self.mpv.step(delta)

    def do_seek(self, fraction):
        """To a place in the track, 0 to 1."""
        fraction = max(0.0, min(1.0, float(fraction)))
        source = self.source()
        if source == "cd":
            _, t = self.cd_track()
            self.mpv.command("seek", t["start"] + fraction * max(0, t["seconds"] - 1), "absolute")
        elif source == "jellyfin":
            self.mpv.command("seek", fraction * 100, "absolute-percent")

    def do_volume(self, level=None, delta=0):
        level = self.volume.level + int(delta) if level is None else int(level)
        self.volume.set(level, self.settings["volume_cap"])
        self.settings.set("volume", self.volume.level)

    def do_brightness(self, delta):
        """The screen's light, in steps, never all the way off."""
        level = max(10, min(100, self.settings["brightness"] + int(delta)))
        self.settings.set("brightness", level)
        if self.screen:
            self.screen.light(level)

    def do_sleep_after(self, delta):
        """How long without a touch before the screen goes dark: a step shorter or longer; after the longest, never."""
        now = self.settings["sleep_seconds"]
        at = SLEEP_SECONDS.index(now) if now in SLEEP_SECONDS else SLEEP_SECONDS.index(600)
        at = max(0, min(len(SLEEP_SECONDS) - 1, at + (1 if int(delta) > 0 else -1)))
        self.settings.set("sleep_seconds", SLEEP_SECONDS[at])

    def do_skip(self, seconds):
        """A few seconds on or back in what plays (not the radio, which is live)."""
        seconds = float(seconds)
        source = self.source()
        if source == "cd":          # not past the ends of the track: that is what next and previous are for
            _, t = self.cd_track()
            pos = (self.mpv.props.get("time-pos") or 0) + seconds
            self.mpv.command("seek", max(t["start"], min(t["start"] + t["seconds"] - 1, pos)), "absolute")
        elif source == "jellyfin":
            self.mpv.command("seek", seconds, "relative")

    def on(self, source):
        """Whether a function (cd, radio, bluetooth, library) is on: Inställningar, Funktioner."""
        return bool(self.settings["show_" + source])

    def do_show(self, source):
        """Turns a function on or off. Off, it is not on the home page and does nothing:
        what it played stops, a disc put in does not play, Blåtand's radio is off."""
        if source not in Settings.SOURCES:
            raise ValueError(source)
        self.settings.set("show_" + source, 0 if self.on(source) else 1)
        if source == "bluetooth":
            self.bt_power()
        elif not self.on(source) and self.playing == {"library": "jellyfin"}.get(source, source):
            self.mpv.stop()
            self.playing = None

    def bt_power(self):
        """Blåtand's radio as the setting says: also at start, as the adapter remembers nothing."""
        if not self.bt:
            return
        on = self.on("bluetooth")
        try:
            self.bt.power(on)
        except Exception as e:
            print("bluetooth:", repr(e), flush=True)
        if not on:
            self.bt_shown, self.pairing_until, self.bt_was_playing = False, 0, False

    def do_theme(self):
        """The page's colours and typefaces: the next of paper, ink and Philips."""
        themes = ["paper", "ink", "philips"]
        now = self.settings["theme"]
        self.settings.set("theme", themes[(themes.index(now) + 1) % len(themes) if now in themes else 0])

    def do_mono(self):
        """Left and right mixed into one, for an amplifier with one channel, or stereo again."""
        self.settings.set("mono", 0 if self.settings["mono"] else 1)
        self.sound_out()

    def sound_out(self):
        """Stereo or mono, as the setting says (system/asound.conf): mpv plays to the
        one output or the other at once; a phone's sound, which bluealsa-aplay plays,
        follows when that service has been restarted with the choice in sound.env."""
        pcm = "pioneer_mono" if self.settings["mono"] else "default"
        self.mpv.set("audio-device", "alsa/pioneer_mono" if self.settings["mono"] else "alsa")
        path, line = os.path.join(self.state_dir, "sound.env"), f"PIONEER_PCM={pcm}\n"
        try:
            with open(path) as f:
                if f.read() == line:
                    return
        except OSError:
            if pcm == "default":
                return                  # never set, and the service's own default is stereo
        try:
            with open(path + ".tmp", "w") as f:
                f.write(line)
            os.replace(path + ".tmp", path)
            subprocess.Popen(["systemctl", "restart", "bluealsa-aplay"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError as e:
            print("sound:", repr(e), flush=True)

    def do_flip(self):
        """The picture the other way up, for a screen mounted so: the page turns itself, and the touches with it."""
        self.settings.set("flipped", 0 if self.settings["flipped"] else 1)

    def do_mute(self):
        self.volume.toggle_mute()

    def do_radio(self, index):
        self.play_radio(int(index) % len(self.channels))

    def do_cd(self, index):
        if self.cd_album:
            self.play_cd(int(index) % len(self.cd_album["tracks"]))

    def do_play(self, list, index, title="", via=""):
        """A track of one of the library's lists the screen has asked for; title is the list's
        name, via the way in on the home page it was found by (albums, artists, …)."""
        tracks = self.lists.get(list)
        if tracks is None and list == safe_name(list):       # shown from what the screen kept: ours is on the disk, or the card
            kind, _, item = list.partition("/")
            tracks = self.disk.items(kind, item or None) if self.disk.ready() else (self._kept_on_disk(list) or {}).get("tracks")
        if tracks:
            self.play_tracks(tracks, int(index) % len(tracks), str(title), str(via))

    def do_eject(self):
        """Opens the tray. The disc stops first, and the drive is let go of, or it will not open."""
        if self.playing == "cd":
            self.mpv.stop()
            self.playing = None

        def run():
            time.sleep(0.7)
            try:
                cd.eject()
            except OSError as e:
                print("cd eject:", repr(e), flush=True)
        threading.Thread(target=run, daemon=True).start()

    def play_item(self, kind, item, shuffle=False, title="", via=""):
        """An album, a playlist or all of an artist from the start, or shuffled, without
        opening it first. Called without the lock: it asks Jellyfin for the tracks."""
        if kind == "artist":
            if not self.on("library"):
                raise ValueError("avstängd: library")
            found = self.disk.items("artist_tracks", item) if self.disk.ready() else self.jf.artist_tracks(item)
        else:
            found = self.lists[self.library(kind, item)["play"]]
        with self.lock:
            tracks = list(found)
            if not tracks:
                return
            if shuffle:
                random.shuffle(tracks)
            self.play_tracks(tracks, 0, title, via)
            if shuffle:
                self.shuffled, self.unshuffled = True, list(found)

    # Minns, Blanda, Upprepa and Sovtimer: a touch steps or turns; held (off), each is turned off.
    def do_like(self, off=False):
        if self.liked():
            self.forget()
        elif not off:
            self.like()

    def do_shuffle(self, off=False):
        if not off or self.shuffled:
            self.toggle_shuffle()

    def do_repeat(self, off=False):
        if off:
            self.repeat = "no"
            self.mpv.set("loop-file", "no")
            self.mpv.set("loop-playlist", "no")
        else:
            self.cycle_repeat()

    def do_timer(self, off=False):
        if off:
            self.timer_end = None
            if self.volume.fade:
                self.volume.fade = 0
                self.volume.apply()
        else:
            self.cycle_timer()

    def do_sleep(self):
        """The power button: while something plays the screen rests, else it goes dark."""
        self.rest() if self.sounding() else self.go_to_sleep()

    def do_save(self):
        if self.cd_album:
            self.ripper.start(self.cd_album, self.cd_toc)

    def do_pairing(self, on=True):
        """The Blåtand screen is open (asked again every half minute while it is), or was left."""
        self.pairing_until = self.now + PAIRING_SECONDS if on and self.settings["show_bluetooth"] else 0

    # ------------------------------------------------------------ the library
    def library(self, kind, item=None):
        """Rows for the screen from Jellyfin, kept: a list asked for before is answered at
        once from what is kept (in memory, and on the Pi's card between starts), and asked
        of Jellyfin again in the background when it has grown old. A list of tracks is
        also kept, by the name it is returned with, for do_play. Called without the lock."""
        if not self.on("library"):
            raise ValueError("avstängd: library")
        key = f"{kind}/{item}" if item else kind
        if key != safe_name(key):
            raise ValueError(f"okänd lista: {key}")
        if self.disk.ready():       # the disk's library: the same with a network and without
            return self._page(kind, key, self.disk.items(kind, item))
        with self.lock:
            kept = self.kept.get(key)
        if kept is None:
            kept = self._kept_on_disk(key)
        if kept is None:
            return self._fetch(kind, item, key)["page"]
        with self.lock:
            self.kept[key] = kept
            if kept.get("tracks") is not None:
                self._remember(key, kept["tracks"])
            old = time.time() - kept["at"] > (LIST_SECONDS_QUICK if kind in ("most", "recent", "added") else LIST_SECONDS)
            if old and self.server and key not in self.fetching:
                self.fetching.add(key)
                threading.Thread(target=self._refresh, args=(kind, item, key), daemon=True).start()
        return kept["page"]

    def _remember(self, key, tracks):
        self.lists[key] = tracks
        self.lists.move_to_end(key)
        while len(self.lists) > 40:
            self.lists.popitem(last=False)

    def _refresh(self, kind, item, key):
        try:
            self._fetch(kind, item, key)
        except Exception as e:      # the server is away: what is kept goes on being shown
            print("library:", key, repr(e), flush=True)
        finally:
            with self.lock:
                self.fetching.discard(key)

    def _kept_on_disk(self, key):
        try:
            with open(os.path.join(self.cache_dir, "lists", key.replace("/", "_") + ".json")) as f:
                return json.load(f)
        except (OSError, ValueError):
            return None

    def _page(self, kind, key, items):
        """The screen's rows of a list of Jellyfin's items (albums, artists, playlists or
        tracks, from the server or from the disk's index). A list of tracks is remembered
        by its name, for do_play."""
        # A row has a picture only where there is one: of sixteen hundred artists a
        # dozen have, and the screen asked for all the others' in vain.
        pictured = lambda x: bool((x.get("ImageTags") or {}).get("Primary"))
        thumb = lambda x: f"/cover/library/{x['Id']}?w=120" if pictured(x) else None
        if kind in ("albums", "added", "artist"):
            return {"rows": [{"label": a["Name"], "value": str(a.get("ProductionYear") or ""),
                             "sub": a.get("AlbumArtist") or "", "open": f"album/{a['Id']}", "cover": thumb(a)}
                            for a in items]}
        if kind == "artists":
            return {"rows": [{"label": a["Name"], "open": f"artist/{a['Id']}", "cover": thumb(a)} for a in items]}
        if kind == "playlists":
            return {"rows": [{"label": p["Name"], "open": f"playlist/{p['Id']}", "cover": thumb(p)} for p in items]}
        # An album's tracks by number and length; other lists (playlists, suggestions) by artist.
        if kind == "album" and all(t.get("IndexNumber") for t in items):
            rows = [{"num": t["IndexNumber"], "label": t.get("Name", ""), "value": clock(jellyfin.seconds(t))}
                    for t in items]
        else:
            rows = [{"label": t.get("Name", ""), "sub": jellyfin.artist(t), "value": clock(jellyfin.seconds(t)),
                     "cover": f"/cover/library/{t['AlbumId']}?w=120" if t.get("AlbumPrimaryImageTag") and t.get("AlbumId")
                     else thumb(t)} for t in items]
        with self.lock:
            self._remember(key, items)
        return {"rows": rows, "play": key}

    def _fetch(self, kind, item, key):
        """Asks Jellyfin for a list, makes the screen's rows of it, and keeps both."""
        jf = self.jf
        tracks = None
        if kind in ("albums", "added", "artist"):
            items = jf.recently_added() if kind == "added" else jf.albums(item)
        elif kind == "artists":
            items = jf.artists()
        elif kind == "playlists":
            items = jf.playlists()
        elif kind in ("album", "playlist"):
            items = tracks = jf.tracks({"Id": item, "Type": "Playlist" if kind == "playlist" else "MusicAlbum"})
        elif kind in ("most", "recent"):
            items = tracks = jf.most_played() if kind == "most" else jf.recently_played()
        else:
            raise ValueError(f"okänd lista: {kind}")
        kept = {"at": time.time(), "page": self._page(kind, key, items), "tracks": tracks}
        with self.lock:
            self.kept[key] = kept
        try:
            path = os.path.join(self.cache_dir, "lists", key.replace("/", "_") + ".json")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path + ".tmp", "w") as f:
                json.dump(kept, f, ensure_ascii=False)
            os.replace(path + ".tmp", path)
        except OSError as e:
            print("library: keep:", repr(e), flush=True)
        return kept

    def warm(self):
        """In the background, from the start: the library's big lists are fetched and kept,
        and then every picture their rows show, so the screen never waits for one. Again
        every half hour, which also finds what is new."""
        def run():
            while True:
                # Not with a disk: a sync has fetched it all, and the lists are the disk's own.
                if self.jf and self.server and self.on("library") and not self.disk.ready():
                    for kind in ("playlists", "albums", "artists", "added", "most", "recent"):
                        try:
                            page = self._fetch(kind, None, kind)["page"]
                        except Exception as e:
                            print("library: warm:", kind, repr(e), flush=True)
                            continue
                        for row in page["rows"]:
                            if row.get("cover"):
                                kind_, item = row["cover"].split("?")[0].split("/")[2:4]
                                self.cover(kind_, item, 120)
                                time.sleep(0.02)
                time.sleep(1800 if self.server else 30)
        threading.Thread(target=run, daemon=True).start()

    def join_known(self):
        """With no network: listens for the saved ones and joins the preferred one in reach
        (a phone's hotspot just turned on), in the background. NetworkManager would by
        itself too, but gives a network up after a few tries: this never does."""
        self.joining = True
        def run():
            try:
                wifi.auto()
            except Exception as e:
                print("wifi: auto:", type(e).__name__, flush=True)
            finally:
                self.joining = False
        threading.Thread(target=run, daemon=True).start()

    def watch_server(self):
        """In the background: whether Jellyfin answers, asked every quarter of a minute. When
        it does again, the plays counted without it are sent."""
        def run():
            while True:
                # For the Wifi page: our own address on the network, and Tailscale's.
                self.addresses = {"lan": wifi.address(), "tailscale": wifi.tailscale()}
                was, self.server = self.server, bool(self.jf) and wifi.online() and self.jf.reachable()
                if self.server and (not was or os.path.exists(self.waiting_plays)):
                    self.send_plays()
                if self.server and self.disk.interrupted():
                    self.disk.start()       # a sync cut off by a restart goes on
                time.sleep(15)
        threading.Thread(target=run, daemon=True).start()

    def send_plays(self):
        """Tells Jellyfin of the plays counted while it could not be reached, each with its time."""
        try:
            with open(self.waiting_plays) as f:
                lines = [json.loads(line) for line in f if line.strip()]
        except (OSError, ValueError):
            return
        left = []
        for play in lines:
            try:
                if not left:
                    self.jf.mark_played({"Id": play["id"]}, play["when"])
                else:
                    left.append(play)
            except Exception as e:
                print("jellyfin played:", repr(e), flush=True)
                left.append(play)
        with self.lock:
            if left:
                with open(self.waiting_plays + ".tmp", "w") as f:
                    f.writelines(json.dumps(p) + "\n" for p in left)
                os.replace(self.waiting_plays + ".tmp", self.waiting_plays)
            else:
                os.remove(self.waiting_plays)

    def before_sync(self, say):
        """What a sync does first, towards the server: the plays, then the discs saved here,
        each named anew if it was saved with no network, and sent."""
        say("Skickar spelningar")
        self.send_plays()
        waiting = self.ripper.waiting()
        for n, discid in enumerate(waiting):
            say("Skickar skivor", n, len(waiting))
            try:
                self.ripper.name(discid, self.state_dir)
                self.ripper.send(discid)
            except Exception as e:
                print("rip: send:", discid, repr(e), flush=True)

    def do_sync(self, what="start"):
        """The Synk page: "check" tells what a sync would fetch, "start" does it, "stop" ends it."""
        if what == "stop":
            self.disk.stop.set()
        elif what == "check":
            self.disk.check()
        else:
            self.disk.start()

    def cover(self, kind, item, width=480):
        """A picture for the screen: (bytes, content type), or None. An album's, a
        playlist's or an artist's from Jellyfin, the disc's, or an SR channel's. Kept on the
        Pi's card, so each is fetched once; that there is none is kept too, for a week.
        Called without the lock."""
        if kind == "library" and str(item).startswith("cd-"):       # a disc saved here: its own folder.jpg
            data = self.ripper.cover_of(str(item)[3:])
            return (data, "image/jpeg") if data else None
        name = safe_name(f"{item}-{int(width)}")
        path = os.path.join(self.cache_dir, "covers", safe_name(kind), name)
        try:
            with open(path, "rb") as f:
                data = f.read()
            return data, picture_kind(data)
        except OSError:
            pass
        try:
            if time.time() - os.path.getmtime(path + ".none") < 7 * 86400:
                return None
        except OSError:
            pass
        if kind != "cd" and not (self.server if kind == "library" else self.online):
            return None             # no network: nothing to ask, and nothing learnt to keep
        found = None
        try:
            if kind == "library" and self.jf:
                found = self.jf.image(item, width)
            elif kind == "radio":
                found = radio.image(self.channels[int(item)]["id"])
            elif kind == "cd":      # the disc's own, kept by cd.py; its names, and so its cover, can come late
                album = self.cd_album
                data = cd.cover(album, self.state_dir) if album and album["discid"] == item else None
                return (data, "image/jpeg") if data else None
        except Exception as e:      # no network: asked again next time
            print("cover:", kind, item, repr(e), flush=True)
            return None
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path + (".tmp" if found else ".none"), "wb") as f:
                f.write(found[0] if found else b"")
            if found:
                os.replace(path + ".tmp", path)
        except OSError as e:
            print("cover: keep:", repr(e), flush=True)
        return (found[0], picture_kind(found[0])) if found else None

    def play_tracks(self, tracks, start, title="", via=""):
        self.pause_phone()
        self.queue_title = title        # the list's name: a playlist's, an album's
        self.queue_via = via            # the way in it was found by, for the home page to mark
        self.shuffled, self.unshuffled = False, []
        self.queue = tracks
        self.counted = set()
        self.playing = "jellyfin"
        self.mpv.play([self.url_of(t) for t in tracks], start,
                      headers=[f"Authorization: {self.jf.auth}"] if self.jf else [])

    def url_of(self, track):
        """Where a track is played from: its file on the disk if it is there, else the server."""
        return self.disk.file(track) or (self.jf.stream_url(track) if self.jf and track.get("Id") else "")

    # ------------------------------------------------------------ Minns, shuffle, repeat, the sleep timer
    def now_playing(self):
        """All there is to say about what plays now, for the inbox: {} when nothing does."""
        p = self.mpv.props
        if self.bt_playing():
            st = self.bt.state
            return {"source": "blåtand", "device": st.get("device"), "title": st.get("title") or None,
                    "artist": st.get("artist") or None, "position": round(st.get("position") or 0)}
        if p.get("idle-active"):
            return {}
        if self.playing == "jellyfin":
            i = p.get("playlist-pos")
            if i is None or not 0 <= i < len(self.queue):
                return {}
            t = self.queue[i]
            return {"source": "bibliotek", "title": t.get("Name"), "artist": jellyfin.artist(t) or None,
                    "album": t.get("Album"), "year": t.get("ProductionYear"), "jellyfin_id": t.get("Id"),
                    "duration": round(jellyfin.seconds(t)), "position": round(p.get("time-pos") or 0)}
        if self.playing == "cd" and self.cd_album:
            i, t = self.cd_track()
            a = self.cd_album
            return {"source": "cd", "title": t["title"], "artist": t["artist"] or a["artist"] or None,
                    "album": a["title"], "year": a["year"] or None, "track": t["number"],
                    "discid": a["discid"], "musicbrainz_release": a["musicbrainz_release"],
                    "position": round((self.mpv.props.get("time-pos") or 0) - t["start"])}
        if self.playing == "radio":
            ch = self.channels[self.channel]
            out = {"source": "radio", "station": ch["name"], "sr_id": ch.get("id"), "stream": radio.stream_url(ch)}
            if "id" in ch:
                info = self.radio_info.get(ch["id"], {})
                if info.get("now"):
                    out.update(programme=info["now"][0], programme_time=info["now"][1])
                if info.get("next"):
                    out.update(next=info["next"][0], next_time=info["next"][1])
            else:
                song = p.get("media-title") or ""
                if song and song not in (ch["url"], ch["url"].rsplit("/", 1)[-1]):
                    out["song"] = song
            return out
        return {}

    def _like_key(self, item):
        return tuple(item.get(k) for k in ("source", "title", "artist", "station", "programme", "song"))

    def liked(self):
        item = self.now_playing()
        return bool(item) and self._like_key(item) in self.likes

    def like(self):
        """Saves what plays, with when, as one JSON line in the inbox."""
        item = self.now_playing()
        if not item:
            return
        item = {"liked": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
                **{k: v for k, v in item.items() if v not in (None, "")}}
        os.makedirs(os.path.dirname(self.inbox), exist_ok=True)
        with open(self.inbox, "a") as f:
            f.write(json.dumps(item, ensure_ascii=False) + "\n")
            f.flush()
            os.fsync(f.fileno())
        self.likes.add(self._like_key(item))

    def forget(self):
        """Takes what plays out of the inbox again: the file is written beside and renamed over."""
        key = self._like_key(self.now_playing())
        try:
            with open(self.inbox) as f:
                lines = f.readlines()
        except OSError:
            lines = []
        keep = [line for line in lines if line.strip() and self._like_key(json.loads(line)) != key]
        with open(self.inbox + ".tmp", "w") as f:
            f.writelines(keep)
            f.flush()
            os.fsync(f.fileno())
        os.replace(self.inbox + ".tmp", self.inbox)
        self.likes.discard(key)
    def reorder(self, tracks):
        """Puts tracks in mpv's playlist around the track that plays, which plays on."""
        i = self.mpv.props.get("playlist-pos")
        if i is None or not 0 <= i < len(self.queue):
            return
        current = self.queue[i]
        self.mpv.command("playlist-clear")              # all but the one that plays
        for t in tracks:
            if t is not current:
                self.mpv.command("loadfile", self.url_of(t), "append")
        k = tracks.index(current)
        if k:
            self.mpv.command("playlist-move", 0, k + 1)
        self.queue = tracks
        self.counted = set()


    def toggle_shuffle(self):
        if self.playing != "jellyfin" or not self.queue:
            return
        if self.shuffled:
            self.reorder(self.unshuffled)
        else:
            self.unshuffled = list(self.queue)
            i = self.mpv.props.get("playlist-pos") or 0
            rest = [t for j, t in enumerate(self.queue) if j != i]
            random.shuffle(rest)
            self.reorder([self.queue[i]] + rest)
        self.shuffled = not self.shuffled

    def cycle_repeat(self):
        if self.playing == "cd":            # the disc is one file to mpv: again from the start, or not
            self.repeat = "no" if self.repeat == "list" else "list"
            self.mpv.set("loop-file", "inf" if self.repeat == "list" else "no")
            return
        self.repeat = {"no": "track", "track": "list", "list": "no"}[self.repeat]
        self.mpv.set("loop-file", "inf" if self.repeat == "track" else "no")
        self.mpv.set("loop-playlist", "inf" if self.repeat == "list" else "no")

    def cycle_timer(self):
        minutes = round((self.timer_end - self.now) / 60) if self.timer_end else 0
        nxt = next((m for m in TIMER_MINUTES if m > minutes), 0)
        self.timer_end = self.now + nxt * 60 if nxt else None
        if self.volume.fade:
            self.volume.fade = 0
            self.volume.apply()


    def run_timer(self, now):
        """The last half minute fades out; at the end everything stops and the screen sleeps."""
        if not self.timer_end:
            return
        left = self.timer_end - now
        fade = round(FADE_DB * (1 - max(0.0, left) / FADE_SECONDS)) if left < FADE_SECONDS else 0
        if fade != self.volume.fade:
            self.volume.fade = fade
            self.volume.apply()
        if left <= 0:
            self.timer_end = None
            self.mpv.stop()
            self.pause_phone()
            self.volume.fade = 0
            self.volume.apply()
            self.go_to_sleep()

    def count_play(self):
        """Half a track, or four minutes of it, counts as a play, as in Jellyfin's own apps.
        Counted on the disk at once; told to Jellyfin now, or when it next answers."""
        p = self.mpv.props
        i, pos, dur = p.get("playlist-pos"), p.get("time-pos") or 0, p.get("duration") or 0
        if self.playing != "jellyfin" or i is None or not 0 <= i < len(self.queue) or i in self.counted:
            return
        if dur and pos >= min(240, dur / 2):
            self.counted.add(i)
            track = self.queue[i]
            when = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            self.disk.played(track, when)
            if not self.jf or str(track.get("Id", "")).startswith("cd-"):
                return              # a disc saved here: Jellyfin does not know it yet

            def run():
                try:
                    if not self.server:
                        raise OSError("no server")
                    self.jf.mark_played(track, when)
                except Exception:
                    with self.lock, open(self.waiting_plays, "a") as f:
                        f.write(json.dumps({"id": track["Id"], "when": when}) + "\n")
            threading.Thread(target=run, daemon=True).start()

    # ------------------------------------------------------------ the CD
    def disc_changed(self, disc):
        """From cd.watch(): a disc in reads its tracks in the background, which is
        quick, so a disc put in can start at once; the names follow when found.
        A disc out stops it, if it played."""
        self.disc = disc
        self.cd_album = None
        self.cd_error = False
        first, self.disc_first = self.disc_first, False
        # Shut and empty for a while, not for a moment while a shut tray is read.
        if disc == "empty":
            self.empty_since = time.monotonic()
        elif self.empty_since is not None:
            if time.monotonic() - self.empty_since >= EMPTY_SECONDS:
                self.disc_emptied = True
            self.empty_since = None
        if disc == "audio":
            def run():
                try:
                    toc = self.cd_toc = cd.read_toc()
                    self.cd_album = cd.album(toc, self.state_dir, look_up=False)
                except Exception as e:
                    print("cd:", repr(e), flush=True)
                    self.cd_error = True
                    return
                discid = toc["discid"]
                # Another disc plays at once, and so does the same one taken out and put back
                # (the tray shut empty in between); the tray only opened and shut, nothing happens.
                if not first and (discid != self.last_disc or self.disc_emptied):
                    self.disc_put_in = discid
                self.last_disc, self.disc_emptied = discid, False
                try:
                    named = cd.album(toc, self.state_dir)
                except Exception as e:
                    print("cd names:", repr(e), flush=True)
                    return
                if self.disc == "audio" and self.last_disc == discid:     # still the same disc in
                    self.cd_album = named
            threading.Thread(target=run, daemon=True).start()
        else:
            self.disc_out = True            # for tick(): from the main loop, not this thread

    def disc_taken_out(self):
        """Stops the disc if it played."""
        self.disc_out = False
        if self.playing == "cd":
            self.mpv.stop()
            self.playing = None

    def disc_in(self, now):
        """A disc put in plays from its first track, with the screen lit and on Spelas nu."""
        self.disc_put_in = None
        self.wake(now)
        self.play_cd(0)
        self.show += 1

    def cd_track(self):
        """The track playing, by where in the disc the time is: (index, track)."""
        tracks = self.cd_album["tracks"]
        pos = self.mpv.props.get("time-pos") or 0
        i = max((k for k, t in enumerate(tracks) if t["start"] <= pos + 0.5), default=0)
        return i, tracks[i]

    def cd_seek(self, index):
        tracks = self.cd_album["tracks"]
        self.mpv.command("seek", tracks[index % len(tracks)]["start"], "absolute")

    def play_cd(self, index):
        self.pause_phone()
        self.playing = "cd"
        self.queue = []
        self.repeat = "no"
        self.mpv.set("loop-file", "no")
        self.mpv.load("cdda://" + cd.DEVICE, self.cd_album["tracks"][index]["start"])
    def play_radio(self, index):
        self.pause_phone()
        self.channel = index
        self.playing = "radio"
        self.queue = []
        self.mpv.play([radio.stream_url(self.channels[index])])
        self.radio_fetched = None       # fetch what is on now

    def fetch_radio(self):
        def run():
            for ch in self.channels:
                if "id" not in ch:
                    continue
                try:
                    self.radio_info[ch["id"]] = radio.now_next(ch["id"])
                except Exception as e:
                    print("radio:", ch["id"], repr(e), flush=True)
        threading.Thread(target=run, daemon=True).start()

    # bluetooth: one source at a time, so a phone that starts playing stops
    # mpv, and mpv starting pauses the phone.

    def bt_control(self, method):
        try:
            self.bt.control(method)
        except Exception as e:
            print("bluetooth:", repr(e), flush=True)

    def bt_playing(self):
        st = self.bt.state if self.bt else {}
        return st.get("status") == "playing" or bool(st.get("streaming"))

    def pause_phone(self):
        if self.bt_playing():
            self.bt_control("Pause")

    def poll_bt(self, now):
        if not self.bt or not self.settings["show_bluetooth"]:
            return
        # Visible only while the Blåtand screen is open, and the screen awake.
        show = now < self.pairing_until and not self.asleep
        if show != self.bt_shown:
            try:
                self.bt.visible(show)
                self.bt_shown = show
            except Exception as e:
                print("bluetooth:", repr(e), flush=True)
        if now - self.bt_polled < 1:
            return
        self.bt_polled = now
        try:
            st = self.bt.poll()
        except Exception as e:
            print("bluetooth:", repr(e), flush=True)
            return
        if st and now - self.bt_tethered > 60 and not self.bt.online():
            # No Wi-Fi: the connected phone's internet, if it shares it over Bluetooth.
            self.bt_tethered = now
            threading.Thread(target=self.bt.tether, daemon=True).start()
        was, playing = self.bt_was_playing, self.bt_playing()
        self.bt_was_playing = playing
        if playing and not self.mpv.props.get("idle-active"):
            self.mpv.stop()
        if playing and not was:
            # The phone started: Spelas nu, and light the screen if it slept.
            self.show += 1
            self.wake(now)
        boost = self.settings["bluetooth_boost"] if playing else 0
        if boost != self.volume.boost:
            self.volume.boost = boost
            self.volume.apply()

    # ------------------------------------------------------------ the screen's light, the clock
    def sounding(self):
        """Whether something plays now: not paused, not stopped."""
        p = self.mpv.props
        return self.bt_playing() or (not p.get("idle-active") and not p.get("pause"))

    def go_to_sleep(self):
        self.asleep, self.resting = True, False
        if self.screen:
            self.screen.light(0)

    def rest(self):
        """Nothing was touched for a while, but it plays: the screen stays on, dim,
        with only the cover and the player's name."""
        self.resting, self.silent_since = True, None
        if self.screen:
            self.screen.light(max(1, self.settings["brightness"] * REST_PERCENT // 100))

    def wake(self, now):
        self.last_press = now
        if (self.asleep or self.resting) and self.screen:
            self.screen.light(self.settings["brightness"])
        self.asleep = self.resting = False

    def tick(self, now):
        self.now = now
        self.run_timer(now)
        p = self.mpv.props
        waiting = (self.playing in ("cd", "jellyfin", "radio") and not p.get("idle-active")
                   and not p.get("pause") and bool(p.get("core-idle")))
        self.waiting_since = (self.waiting_since or now) if waiting else None
        if self.disc_out:
            self.disc_taken_out()
        if self.disc_put_in:
            if self.on("cd"):
                self.disc_in(now)
            self.disc_put_in = None
        after = self.settings["sleep_seconds"]
        if after and not self.asleep and not self.resting and now - self.last_press > after:
            self.rest() if self.sounding() else self.go_to_sleep()
        if self.resting:        # what played has ended, or was paused from a phone: dark after a while
            self.silent_since = None if self.sounding() else (self.silent_since or now)
            if self.silent_since and now - self.silent_since > REST_GRACE:
                self.go_to_sleep()
        if self.on("radio") and self.online and (self.radio_fetched is None or now - self.radio_fetched > 60):
            self.radio_fetched = now
            self.fetch_radio()
        self.count_play()
        self.poll_bt(now)
        # With no way out, the radio listens for networks often, so a saved one that turns
        # up (a phone's hotspot) is joined within moments, with nothing touched.
        if now - self.net_checked > 5:
            self.net_checked = now
            self.online = wifi.online()
            if not self.online and now - self.net_scanned > 20 and not self.joining:
                self.net_scanned = now
                self.join_known()
