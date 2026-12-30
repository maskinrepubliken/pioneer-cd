"""Saving a CD: MP3 files on the Pi, and later into Jellyfin's music on the server.

The drive reads one place at a time, so playing and saving cannot share it
without the playing stuttering: the disc is saved only while it does not
play. cdparanoia reads a track at a time (its fast mode, -Z, about 7×: the
paranoid modes read slower than the music plays on this drive), and is
stopped (SIGSTOP) the moment the disc plays again and goes on (SIGCONT)
when it stops or pauses. ffmpeg encodes each track to MP3, 320 kbit/s with
ID3v2.3 tags, which every player plays (FLAC did not play on the phones here).

A cover goes with it: <state>/cd/<disc id>.jpg if there is one (put there
by hand, say), or else the front from the Cover Art Archive when MusicBrainz
knows the release. It is folder.jpg beside the tracks, which Jellyfin reads,
and is embedded in each MP3, which phones show.

Saving needs no network. What is saved stays on the Pi,
<state>/cd-rips/<disc id>/<artist>/<album>/NN title.mp3, with saved.json
beside it saying what it is, and is in the player's own library at once
(local_albums, for disk.py). Sending it to the server is a step of its own,
done by a sync (send): the album goes as a tar stream over ssh, with a key
the server only lets unpack into its Pioneer CD folder, Jellyfin is told the
folder is new, and done.json marks it sent. A disc saved with no network has
only the names on the disc itself, or none: before it is sent its names are
looked up again and the files named anew (name).

A disc taken out stops the saving; put back, it goes on from the tracks
already saved.
"""
import json
import os
import signal
import subprocess
import threading
import time

from . import cd

READ = ["cdparanoia", "-q", "-Z", "-d", cd.DEVICE]


def safe(name):
    """A name fit for a folder or a file, on the Pi and on the server."""
    name = "".join("-" if c in '/\\:*?"<>|' else c for c in name).strip().lstrip(".")
    return name[:120] or "Okänd"


def folders(album):
    """(artist, album) folder names: a disc with no album title gets its barcode or id."""
    artist = album["artist"] or "Okänd artist"
    title = album["title"]
    if title in ("CD", "Okänd skiva"):
        title = f"Skiva {album.get('barcode') or album['discid'][:8]}"
    return safe(artist), safe(title)


class Ripper:
    def __init__(self, state, upload, jellyfin, playing, disc_id):
        """upload: the config's [upload] table (host, key, folder); playing(): whether the
        disc plays now; disc_id(): the id of the disc in the drive, or None."""
        self.root = os.path.join(state, "cd-rips")
        self.upload, self.jf, self.playing, self.disc_id = upload or {}, jellyfin, playing, disc_id
        self.status = {}            # discid -> what the saving of that disc is at, for the screen
        self.thread = None

    def _file(self, discid, name):
        return os.path.join(self.root, discid, name)

    def _json(self, discid, name):
        try:
            with open(self._file(discid, name)) as f:
                return json.load(f)
        except (OSError, ValueError):
            return None

    def _write(self, discid, name, data):
        with open(self._file(discid, name) + ".tmp", "w") as f:
            json.dump(data, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(self._file(discid, name) + ".tmp", self._file(discid, name))

    def sent(self, discid):
        return os.path.exists(self._file(discid, "done.json"))

    def saved(self, discid):
        return self.sent(discid) or os.path.exists(self._file(discid, "saved.json"))

    def state_of(self, discid):
        """For the screen: "skickad", "sparad", "väntar", "3 av 7", "fel", or ""."""
        if self.sent(discid):
            return "skickad"
        if self.saved(discid):
            return "sparad"
        return self.status.get(discid, "")

    def start(self, album, toc=None):
        """Saves album's disc in the background. False if it is saved, or saving, already."""
        if self.saved(album["discid"]) or (self.thread and self.thread.is_alive()):
            return False
        self.status[album["discid"]] = "väntar"
        self.thread = threading.Thread(target=self._run, args=(album, toc), daemon=True)
        self.thread.start()
        return True

    # ------------------------------------------------------------ the work
    def _run(self, album, toc=None):
        discid = album["discid"]
        try:
            artist, title = folders(album)
            where = os.path.join(self.root, discid, artist, title)
            os.makedirs(where, exist_ok=True)
            if toc:
                self._write(discid, "toc.json", toc)        # to look its names up later, if there was no network
            cover = self._cover(album, where)
            tracks = album["tracks"]
            files = []
            for k, track in enumerate(tracks, 1):
                name = f"{track['number']:02d} {safe(track['title'])}.mp3"
                files.append(name)
                if os.path.exists(os.path.join(where, name)):
                    continue
                self.status[discid] = f"{k} av {len(tracks)}"
                wav = os.path.join(self.root, discid, f"{track['number']:02d}.wav")
                if not self._read(discid, track["number"], wav):
                    self.status[discid] = "avbruten"
                    return
                self._encode(wav, os.path.join(where, name), album, track, len(tracks), cover)
            self._saved(discid, album, artist, title, files)
            self.status[discid] = "sparad"
        except Exception as e:
            print("rip:", repr(e), flush=True)
            self.status[discid] = "fel"

    def _saved(self, discid, album, artist, title, files):
        """saved.json: what was saved, for the library here and for sending it on."""
        self._write(discid, "saved.json", {
            "discid": discid, "folders": [artist, title], "title": album["title"], "artist": album["artist"],
            "year": album.get("year") or "", "named": album.get("source") in ("musicbrainz", "file"),
            "saved": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
            "tracks": [{"number": t["number"], "title": t["title"], "artist": t["artist"], "seconds": t["seconds"],
                        "file": f} for t, f in zip(album["tracks"], files)]})

    # ------------------------------------------------------------ the saved discs, here and on their way
    def local_albums(self):
        """The discs saved here, as albums in Jellyfin's own shape, for the library on the
        disk to show beside the server's (disk.py leaves out the ones the server has too)."""
        albums = []
        for discid in sorted(os.listdir(self.root)) if os.path.isdir(self.root) else []:
            saved = self._json(discid, "saved.json")
            if not saved:
                continue
            where = os.path.join(self.root, discid, *saved["folders"])
            album = {"Id": f"cd-{discid}", "Name": saved["title"], "AlbumArtist": saved["artist"] or "Okänd artist",
                     "ProductionYear": int(saved["year"]) if str(saved["year"]).isdigit() else None,
                     "DateCreated": saved.get("saved", ""),
                     "ImageTags": {"Primary": "here"} if os.path.exists(os.path.join(where, "folder.jpg")) else {}}
            album["tracks"] = [{"Id": f"cd-{discid}-{t['number']}", "Name": t["title"], "IndexNumber": t["number"],
                                "Album": album["Name"], "AlbumId": album["Id"],
                                "AlbumArtist": t["artist"] or album["AlbumArtist"],
                                "RunTimeTicks": int(t["seconds"] * 10_000_000), "Path": os.path.join(where, t["file"]),
                                "AlbumPrimaryImageTag": album["ImageTags"].get("Primary")} for t in saved["tracks"]]
            albums.append(album)
        return albums

    def cover_of(self, discid):
        """The saved disc's folder.jpg, or None."""
        saved = self._json(discid, "saved.json")
        try:
            with open(os.path.join(self.root, discid, *saved["folders"], "folder.jpg"), "rb") as f:
                return f.read()
        except (OSError, TypeError):
            return None

    def waiting(self):
        """The discs saved here and not yet sent to the server (none, if there is no server to send to)."""
        if not self.upload.get("host") or not os.path.isdir(self.root):
            return []
        return [d for d in sorted(os.listdir(self.root)) if os.path.exists(self._file(d, "saved.json")) and not self.sent(d)]

    def name(self, discid, state):
        """A disc saved with no network has the disc's own names, or none. Looks them up now,
        and if MusicBrainz knows the disc, names the files and their tags anew."""
        saved, toc = self._json(discid, "saved.json"), self._json(discid, "toc.json")
        if not saved or saved.get("named") or not toc:
            return
        album = cd.album(toc, state)
        if album.get("source") != "musicbrainz":
            return
        artist, title = folders(album)
        old = os.path.join(self.root, discid, *saved["folders"])
        new = os.path.join(self.root, discid, artist, title)
        os.makedirs(new, exist_ok=True)
        cover = self._cover(album, new)
        files = []
        for track, was in zip(album["tracks"], saved["tracks"]):
            name = f"{track['number']:02d} {safe(track['title'])}.mp3"
            self._tag(os.path.join(old, was["file"]), os.path.join(new, name), album, track, len(album["tracks"]), cover)
            files.append(name)
        if os.path.realpath(old) != os.path.realpath(new):
            for was in saved["tracks"]:
                os.remove(os.path.join(old, was["file"]))
            for leftover in (os.path.join(old, "folder.jpg"), ):
                if os.path.exists(leftover):
                    os.remove(leftover)
            for folder in (old, os.path.dirname(old)):
                try:
                    os.rmdir(folder)
                except OSError:
                    pass
        self._saved(discid, album, artist, title, files)

    def send(self, discid):
        """Sends a saved disc to the server, and marks it sent."""
        saved = self._json(discid, "saved.json")
        self._send(discid, *saved["folders"])
        self._write(discid, "done.json", {"artist": saved["folders"][0], "album": saved["folders"][1],
                                          "sent": time.strftime("%Y-%m-%dT%H:%M:%S%z")})

    def _read(self, discid, number, wav):
        """One track to a wav, only while the disc does not play: stopped while it does."""
        while self.playing():
            if self.disc_id() != discid:
                return False
            time.sleep(1)
        proc = subprocess.Popen(READ + [str(number), wav + ".part"], stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL)
        stopped = False
        while proc.poll() is None:
            if self.disc_id() != discid:            # taken out, or another disc
                if stopped:
                    proc.send_signal(signal.SIGCONT)
                proc.kill()
                proc.wait()
                return False
            busy = self.playing()
            if busy and not stopped:
                proc.send_signal(signal.SIGSTOP)
                stopped = True
            elif not busy and stopped:
                proc.send_signal(signal.SIGCONT)
                stopped = False
            time.sleep(0.2)
        if proc.returncode != 0:
            raise RuntimeError(f"cdparanoia: track {number}: exit {proc.returncode}")
        os.replace(wav + ".part", wav)
        return True

    def _cover(self, album, where):
        """folder.jpg in the album's folder, from the disc's cover (cd.cover); None for none."""
        path = os.path.join(where, "folder.jpg")
        if os.path.exists(path):
            return path
        data = cd.cover(album, os.path.dirname(self.root))
        if not data:
            return None
        with open(path, "wb") as f:
            f.write(data)
        return path

    @staticmethod
    def _tags(album, track, total):
        tags = {"title": track["title"], "artist": track["artist"] or album["artist"],
                "album": album["title"], "album_artist": album["artist"], "track": f"{track['number']}/{total}",
                "date": album.get("year") or "", "MusicBrainz Album Id": album.get("musicbrainz_release") or "",
                "MusicBrainz Disc Id": album["discid"], "BARCODE": album.get("barcode") or ""}
        return [arg for k, v in tags.items() if v for arg in ("-metadata", f"{k}={v}")]

    def _encode(self, wav, mp3, album, track, total, cover=None):
        args = ["nice", "-n", "15", "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", wav]
        if cover:           # the cover embedded, as phones want it: an attached picture, the front
            args += ["-i", cover, "-map", "0:a", "-map", "1:v", "-codec:v", "copy", "-disposition:v", "attached_pic",
                     "-metadata:s:v", "title=Album cover", "-metadata:s:v", "comment=Cover (front)"]
        args += ["-codec:a", "libmp3lame", "-b:a", "320k", "-id3v2_version", "3", "-f", "mp3"]
        subprocess.run(args + self._tags(album, track, total) + [mp3 + ".part"], check=True)
        os.replace(mp3 + ".part", mp3)
        os.remove(wav)

    def _tag(self, old, new, album, track, total, cover=None):
        """An MP3 already encoded, with new tags (and the cover, if it had none): the sound is copied as it is."""
        args = ["nice", "-n", "15", "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", old]
        if cover:
            args += ["-i", cover, "-map", "0:a", "-map", "1:v", "-codec:v", "copy", "-disposition:v", "attached_pic",
                     "-metadata:s:v", "title=Album cover", "-metadata:s:v", "comment=Cover (front)"]
        else:
            args += ["-map", "0"]
        args += ["-c", "copy", "-map_metadata", "-1", "-id3v2_version", "3", "-f", "mp3"]
        subprocess.run(args + self._tags(album, track, total) + [new + ".part"], check=True)
        os.replace(new + ".part", new)

    def _send(self, discid, artist, title):
        """The album folder to the server, and word to Jellyfin that it is there."""
        host, key = self.upload.get("host"), self.upload.get("key")
        if not host or not key:
            return                                  # saved on the Pi only
        ssh = ["ssh", "-i", key, "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
               "-o", f"UserKnownHostsFile={os.path.join(os.path.dirname(key), 'known_hosts')}",
               "-o", "StrictHostKeyChecking=accept-new", host]
        tar = subprocess.Popen(["tar", "-C", os.path.join(self.root, discid), "-cf", "-",
                                os.path.join(artist, title)], stdout=subprocess.PIPE)
        sent = subprocess.run(ssh, stdin=tar.stdout, capture_output=True)
        tar.stdout.close()
        if tar.wait() or sent.returncode:
            raise RuntimeError(f"upload: {sent.stderr.decode(errors='replace').strip()[-200:]}")
        folder = self.upload.get("folder")
        if self.jf and folder:
            self.jf.media_updated(os.path.join(folder, artist, title))
