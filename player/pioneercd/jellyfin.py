"""Jellyfin's music: albums, artists, playlists and their tracks.

Reads with an API key (Jellyfin: Dashboard → API Keys) as one user: the one
named in the config, or the first administrator. mpv fetches the audio
itself, with the same key in its Authorization header.
"""
import datetime
import json
import urllib.error
import urllib.parse
import urllib.request

DEVICE_ID = "pioneer-cd"


class Jellyfin:
    def __init__(self, url, api_key, user=""):
        self.url = url.rstrip("/")
        self.key = api_key
        self.wanted = user
        self._uid = None

    @property
    def auth(self):
        return (f'MediaBrowser Client="Pioneer CD", Device="Pioneer CD", DeviceId="{DEVICE_ID}", '
                f'Version="1", Token="{self.key}"')

    def get(self, path, method="GET", timeout=8, **params):
        query = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
        req = urllib.request.Request(f"{self.url}{path}?{query}", headers={"Authorization": self.auth},
                                     method=method)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r) if method == "GET" else None

    def uid(self):
        if not self._uid:
            users = [u for u in self.get("/Users") if not (u.get("Policy") or {}).get("IsDisabled")]
            if self.wanted:
                user = next((u for u in users if u["Name"].lower() == self.wanted.lower()), None)
            else:
                user = next((u for u in users if (u.get("Policy") or {}).get("IsAdministrator")), None)
            user = user or (users or [None])[0]
            if not user:
                raise RuntimeError("Jellyfin har ingen användare")
            self._uid = user["Id"]
        return self._uid

    def _items(self, **params):
        return self.get("/Items", userId=self.uid(), Recursive="true", **params)["Items"]

    def albums(self, artist=None):
        return self._items(IncludeItemTypes="MusicAlbum", AlbumArtistIds=artist,
                           SortBy="ProductionYear,SortName" if artist else "SortName", Fields="ProductionYear")

    def artists(self):
        return self.get("/Artists/AlbumArtists", userId=self.uid(), SortBy="SortName")["Items"]

    def playlists(self):
        return self._items(IncludeItemTypes="Playlist", SortBy="SortName")

    def most_played(self, limit=50):
        return self._items(IncludeItemTypes="Audio", Filters="IsPlayed", SortBy="PlayCount,DatePlayed",
                           SortOrder="Descending", Limit=limit)

    def recently_played(self, limit=50):
        return self._items(IncludeItemTypes="Audio", Filters="IsPlayed", SortBy="DatePlayed",
                           SortOrder="Descending", Limit=limit)

    def recently_added(self, limit=50):
        return self._items(IncludeItemTypes="MusicAlbum", SortBy="DateCreated", SortOrder="Descending",
                           Limit=limit, Fields="ProductionYear")

    def mark_played(self, track, when=None):
        """Counts a play, now or at when (an ISO time in UTC, for a play counted while there
        was no network). Without datePlayed Jellyfin only sets Played, and a track already
        played keeps its count and its date: with it, the count goes up."""
        when = when or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.get(f"/UserPlayedItems/{track['Id']}", method="POST", userId=self.uid(), datePlayed=when)

    # For a copy of the library on a disk (disk.py): everything, and a track's file.
    def all_tracks(self, told=lambda n: None):
        """Every track, with its file's kind and size, asked for five hundred at a time."""
        tracks, start = [], 0
        while True:
            told(len(tracks))
            page = self.get("/Items", timeout=90, userId=self.uid(), Recursive="true", IncludeItemTypes="Audio",
                            Fields="MediaSources,DateCreated", SortBy="SortName", StartIndex=start, Limit=500)
            tracks += page["Items"]
            start += len(page["Items"])
            if not page["Items"] or start >= page.get("TotalRecordCount", 0):
                return tracks

    def all_albums(self):
        return self.get("/Items", timeout=90, userId=self.uid(), Recursive="true", IncludeItemTypes="MusicAlbum",
                        Fields="ProductionYear,DateCreated", SortBy="SortName")["Items"]

    def open(self, track):
        """The track's file as the server has it, to read from."""
        req = urllib.request.Request(self.stream_url(track), headers={"Authorization": self.auth})
        return urllib.request.urlopen(req, timeout=60)

    def reachable(self):
        """Whether the server answers, asked quickly."""
        try:
            with urllib.request.urlopen(f"{self.url}/System/Info/Public", timeout=4):
                return True
        except OSError:
            return False

    def tracks(self, item):
        if item.get("Type") == "Playlist":
            return self.get(f"/Playlists/{item['Id']}/Items", userId=self.uid())["Items"]
        return self._items(ParentId=item["Id"], IncludeItemTypes="Audio",
                           SortBy="ParentIndexNumber,IndexNumber,SortName")

    def artist_tracks(self, artist):
        """All of an artist's songs, album by album."""
        return self._items(ArtistIds=artist, IncludeItemTypes="Audio",
                           SortBy="Album,ParentIndexNumber,IndexNumber,SortName")

    def media_updated(self, path):
        """Tells Jellyfin a folder on the server is new, so it reads it in."""
        body = json.dumps({"Updates": [{"Path": path, "UpdateType": "Created"}]}).encode()
        req = urllib.request.Request(f"{self.url}/Library/Media/Updated", data=body, method="POST",
                                     headers={"Authorization": self.auth, "Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=8).close()

    def image(self, item, width=480):
        """An album's, an artist's or a playlist's picture: (bytes, content type). None for none."""
        req = urllib.request.Request(f"{self.url}/Items/{item}/Images/Primary?maxWidth={width}&quality=85",
                                     headers={"Authorization": self.auth})
        try:
            with urllib.request.urlopen(req, timeout=8) as r:
                return r.read(), r.headers.get("Content-Type", "image/jpeg")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise

    def stream_url(self, track):
        return f"{self.url}/Audio/{track['Id']}/stream?static=true"


def seconds(item):
    return (item.get("RunTimeTicks") or 0) / 10_000_000


def artist(item):
    return item.get("AlbumArtist") or ", ".join(item.get("Artists") or [])
