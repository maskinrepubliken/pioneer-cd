"""The library on a disk of the player's own, for where there is no internet.

A USB disk (system/install.sh mounts the one labelled PICKUP at /mnt/pickup)
holds a copy of Jellyfin's music: every track's file as the server has it,
music/<two letters>/<track id>.<kind>, and index.json, which says what there
is: tracks, albums, artists and playlists, as Jellyfin told them. With that
the library is browsed and played with no network at all. A sync brings it up
to date: it asks Jellyfin for everything, fetches the files that are missing
and removes the ones that are gone. It is started by hand (the Synk page):
the server can be reached from anywhere, and over a phone's hotspot a sync
could cost gigabytes. One cut off by a restart or a power cut goes on by
itself when the server next answers.

With a disk that has an index, the library on the screen is the disk's: the
same with and without a network. What is new on the server comes with the
next sync. Plays are counted here too (plays.json), so Ofta spelade and
Nyligen spelade work offline; they start from Jellyfin's own counts.
"""
import json
import os
import shutil
import threading
import time

KEEP = ("Id", "Name", "Album", "AlbumId", "AlbumArtist", "Artists", "ArtistItems", "AlbumArtists", "IndexNumber",
        "ParentIndexNumber", "RunTimeTicks", "ProductionYear", "AlbumPrimaryImageTag", "ImageTags", "DateCreated")


def trim(item):
    """What of a Jellyfin item the index keeps."""
    out = {k: item[k] for k in KEEP if item.get(k) not in (None, "", [], {})}
    source = (item.get("MediaSources") or [{}])[0]
    if source.get("Container"):
        out["Container"], out["Size"] = source["Container"].split(",")[0], source.get("Size") or 0
    user = item.get("UserData") or {}
    if user.get("PlayCount"):
        out["Plays"], out["Played"] = user["PlayCount"], user.get("LastPlayedDate") or ""
    return out


def write(path, data):
    """JSON beside the old file and renamed over: a power cut leaves the old one."""
    with open(path + ".tmp", "w") as f:
        json.dump(data, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(path + ".tmp", path)


class Disk:
    def __init__(self, path, jellyfin=None, cover=None, before=None):
        """path: the player's folder on the disk. cover(kind, item, width): fetches and keeps a
        picture (the app's). before(say): what a sync does first (plays and discs waiting to
        be sent), given a function to tell what it is at."""
        self.path, self.jf, self.cover, self.before = path, jellyfin, cover, before
        self.index = None           # what the disk holds, as last synced: None for nothing yet
        self.have = set()           # the ids of the tracks whose files are here
        self.plays = {}             # track id -> [count, when last played (ISO)]
        self.extra = lambda: []     # albums that are only here (discs saved and not yet sent): see rip.py
        self.status = {"running": False, "phase": "", "done": 0, "total": 0, "bytes": 0, "bytes_total": 0,
                       "error": "", "checked": None, "last": None}
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.seen = self.there()    # whether the disk was there when last looked (summary)
        self.load()

    # ------------------------------------------------------------ what is here
    def there(self):
        """Whether the disk is plugged in and ours to write."""
        return os.path.isdir(self.path) and os.access(self.path, os.W_OK)

    def ready(self):
        """Whether the library can be had from the disk: it is there and has been synced."""
        return self.index is not None and self.there()

    def load(self):
        self.index, self.have = None, set()
        if not self.there():
            return
        try:
            with open(os.path.join(self.path, "index.json")) as f:
                self.index = json.load(f)
        except (OSError, ValueError):
            pass
        try:
            with open(os.path.join(self.path, "plays.json")) as f:
                self.plays = json.load(f)
        except (OSError, ValueError):
            self.plays = {}
        music = os.path.join(self.path, "music")
        if os.path.isdir(music):
            for sub in os.listdir(music):
                try:
                    self.have.update(name.split(".")[0] for name in os.listdir(os.path.join(music, sub))
                                     if not name.endswith(".part"))
                except OSError:
                    pass
        if self.index:
            self.status["last"] = self.index.get("at")

    def space(self):
        """(bytes free, bytes in all) on the disk, or None."""
        try:
            usage = shutil.disk_usage(self.path)
            return usage.free, usage.total
        except OSError:
            return None

    def file_of(self, track):
        """Where a track's file is, by Jellyfin's item: the path, also if it is not there yet."""
        return os.path.join(self.path, "music", track["Id"][:2], f"{track['Id']}.{track.get('Container') or 'bin'}")

    def file(self, track):
        """A track's file on the disk, or None if it is not here."""
        if track.get("Path"):               # a disc saved here: it has its own place
            return track["Path"] if os.path.exists(track["Path"]) else None
        return self.file_of(track) if track.get("Id") in self.have else None

    def summary(self):
        """For the screen: {"there", "tracks", "have", "free", "total", "synced"}. Asked every
        other second, it is also where a disk plugged in later (or slow to show at start,
        or back after it dropped out) is seen, and read."""
        there = self.there()
        if there and not self.seen and not self.status["running"]:
            self.load()
        self.seen = there
        tracks = (self.index or {}).get("tracks", {})
        space = self.space() if self.there() else None
        return {"there": self.there(), "tracks": len(tracks), "have": sum(1 for i in tracks if i in self.have),
                "free": space[0] if space else 0, "total": space[1] if space else 0,
                "synced": (self.index or {}).get("at")}

    # ------------------------------------------------------------ the library, from the disk
    def _albums(self):
        albums = list(self.index["albums"])
        known = {(a.get("Name"), a.get("AlbumArtist")) for a in albums}
        return albums + [a for a in self.extra() if (a.get("Name"), a.get("AlbumArtist")) not in known]

    def _tracks_of(self, album_id):
        for a in self.extra():
            if a["Id"] == album_id:
                return a["tracks"]
        tracks = [t for t in self.index["tracks"].values() if t.get("AlbumId") == album_id]
        return sorted(tracks, key=lambda t: (t.get("ParentIndexNumber") or 1, t.get("IndexNumber") or 0, t.get("Name", "")))

    def items(self, kind, item=None):
        """What Jellyfin would answer, from the index: a list of albums, artists, playlists or
        tracks, by the same names of lists the app asks Jellyfin for."""
        idx = self.index
        if kind == "albums":
            return self._albums()
        if kind == "added":
            return sorted(self._albums(), key=lambda a: a.get("DateCreated", ""), reverse=True)[:50]
        if kind == "artist":
            mine = [a for a in self._albums() if any(x.get("Id") == item for x in a.get("AlbumArtists") or [])
                    or a.get("AlbumArtist") == item]
            return sorted(mine, key=lambda a: (a.get("ProductionYear") or 0, a.get("Name", "")))
        if kind == "artists":
            known = {a["Name"] for a in idx["artists"]}
            only_here = sorted({a["AlbumArtist"] for a in self.extra() if a.get("AlbumArtist")} - known)
            return idx["artists"] + [{"Id": name, "Name": name} for name in only_here]
        if kind == "playlists":
            return idx["playlists"]
        if kind == "album":
            return self._tracks_of(item)
        if kind == "playlist":
            ids = next((p.get("items", []) for p in idx["playlists"] if p["Id"] == item), [])
            return [idx["tracks"][i] for i in ids if i in idx["tracks"]]
        if kind == "artist_tracks":
            albums = {a["Id"] for a in self.items("artist", item)}
            tracks = [t for t in idx["tracks"].values() if t.get("AlbumId") in albums
                      or any(x.get("Id") == item for x in t.get("ArtistItems") or [])]
            tracks += [t for a in self.extra() if a["Id"] in albums for t in a["tracks"]]
            return sorted(tracks, key=lambda t: (t.get("Album", ""), t.get("ParentIndexNumber") or 1, t.get("IndexNumber") or 0))
        if kind in ("most", "recent"):
            played = [(self.plays[i], t) for i, t in idx["tracks"].items() if i in self.plays]
            played.sort(key=(lambda p: (p[0][0], p[0][1])) if kind == "most" else (lambda p: p[0][1]), reverse=True)
            return [t for _, t in played[:50]]
        raise ValueError(f"okänd lista: {kind}")

    def played(self, track, when):
        """Counts a play here: when is an ISO time."""
        if not self.there() or not track.get("Id"):
            return
        count = self.plays.get(track["Id"], [0, ""])[0]
        self.plays[track["Id"]] = [count + 1, when]
        try:
            write(os.path.join(self.path, "plays.json"), self.plays)
        except OSError as e:
            print("disk: plays:", repr(e), flush=True)

    # ------------------------------------------------------------ the sync
    def _everything(self, say):
        """All of Jellyfin's music, as an index. Raises if the server does not answer."""
        jf = self.jf
        tracks = {t["Id"]: trim(t) for t in jf.all_tracks(lambda n: say("Läser biblioteket", n))}
        playlists = [{**trim(p), "items": [t["Id"] for t in jf.tracks({**p, "Type": "Playlist"})]} for p in jf.playlists()]
        return {"at": time.time(), "tracks": tracks, "albums": [trim(a) for a in jf.all_albums()],
                "artists": [trim(a) for a in jf.artists()], "playlists": playlists}

    def _missing(self, index):
        return [t for i, t in index["tracks"].items() if i not in self.have and t.get("Container")]

    def check(self):
        """Asks the server what there is and tells what a sync would fetch, without fetching."""
        self._run(fetch=False)

    def start(self):
        self._run(fetch=True)

    def _run(self, fetch):
        with self.lock:
            if self.status["running"] or not self.there() or not self.jf:
                return
            self.status.update(running=True, phase="Börjar", done=0, total=0, bytes=0, bytes_total=0, error="")
            self.stop.clear()
        threading.Thread(target=self._work, args=(fetch,), daemon=True).start()

    def interrupted(self):
        """Whether a sync was cut off by a restart or a power cut, and should go on."""
        return self.there() and os.path.exists(os.path.join(self.path, "syncing")) and not self.status["running"]

    def _work(self, fetch):
        st = self.status
        mark = os.path.join(self.path, "syncing")
        def say(phase, done=0, total=0):
            st.update(phase=phase, done=done, total=total)
        try:
            if fetch:
                open(mark, "w").close()        # so a sync cut off by a restart goes on by itself
            if fetch and self.before:
                self.before(say)
            index = self._everything(say)
            if self.stop.is_set():
                return
            missing = self._missing(index)
            st["checked"] = {"at": time.time(), "tracks": len(missing), "bytes": sum(t.get("Size", 0) for t in missing),
                             "all": len(index["tracks"])}
            if not fetch:
                return
            # The index first: what is already here can be played by its new names at once.
            self.index = index
            os.makedirs(self.path, exist_ok=True)
            write(os.path.join(self.path, "index.json"), index)
            for i, t in index["tracks"].items():        # Jellyfin's own counts, where ours are behind
                if t.get("Plays", 0) > self.plays.get(i, [0, ""])[0]:
                    self.plays[i] = [t["Plays"], t.get("Played", "")]
            write(os.path.join(self.path, "plays.json"), self.plays)
            st.update(bytes=0, bytes_total=sum(t.get("Size", 0) for t in missing))
            for n, track in enumerate(missing):
                if self.stop.is_set():
                    return
                say("Hämtar musik", n, len(missing))
                self._download(track)
            self._covers(index, say)
            self._remove_gone(index)
            st["checked"] = {"at": time.time(), "tracks": 0, "bytes": 0, "all": len(index["tracks"])}
            st["last"] = time.time()
        except Exception as e:      # the server went away, the disk is full or was pulled out
            print("disk: sync:", repr(e), flush=True)
            errno = e.errno if isinstance(e, OSError) else None
            st["error"] = ("Disken är full" if errno == 28 else "Disken försvann" if errno in (5, 30) or not self.there()
                           else "Servern svarar inte")
        finally:
            # Stopped by hand, ended or failed: not to be taken up again. Cut off, the mark stays.
            try:
                if fetch and os.path.exists(mark):
                    os.remove(mark)
            except OSError:         # the disk went away under us: the mark stays, and the sync goes on when it is back
                pass
            st.update(running=False, phase="")

    def _download(self, track):
        """One track's file, as the server has it. A file half fetched is not kept."""
        path = self.file_of(track)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with self.jf.open(track) as r, open(path + ".part", "wb") as f:
            while True:
                if self.stop.is_set():
                    break
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
                self.status["bytes"] += len(chunk)
        if self.stop.is_set():
            os.remove(path + ".part")
            return
        os.replace(path + ".part", path)
        self.have.add(track["Id"])

    def _covers(self, index, say):
        """Every picture the screen will ask for, kept (the app's cover does the keeping)."""
        if not self.cover:
            return
        pictured = lambda x: bool((x.get("ImageTags") or {}).get("Primary"))
        wanted = [(a["Id"], w) for a in index["albums"] if pictured(a) for w in (120, 480)]
        wanted += [(x["Id"], 120) for kind in ("artists", "playlists") for x in index[kind] if pictured(x)]
        for n, (item, width) in enumerate(wanted):
            if self.stop.is_set():
                return
            if n % 20 == 0:
                say("Hämtar omslag", n, len(wanted))
            self.cover("library", item, width)

    def _remove_gone(self, index):
        """Files of tracks the server no longer has."""
        for gone in self.have - set(index["tracks"]):
            sub = os.path.join(self.path, "music", gone[:2])
            for name in os.listdir(sub) if os.path.isdir(sub) else []:
                if name.split(".")[0] == gone:
                    os.remove(os.path.join(sub, name))
            self.have.discard(gone)
