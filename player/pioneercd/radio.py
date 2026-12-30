"""The radio: Sveriges Radio's live MP3s, with what is on now and next from
SR's open API (the same streams as the radio in Pioneer TV), and other
stations by their stream's address, which tell the song playing in the
stream itself (mpv's media-title)."""
import datetime
import json
import re
import urllib.request

# An SR channel by its id (api.sr.se/api/v2/channels), which gives what is on,
# another station by its stream. P4 is regional: 206 is P4 Sjuhärad. The
# radio starts on START, fourth in the list; the config can replace both.
#
# The SR channels here name their stream too. SR's own address for a channel's
# stream by its id (sverigesradio.se/topsy/direkt/srapi/<id>.mp3) only passes
# on to the stream, and for some channels, at some times and places, it passed
# on to a web page instead ("reserv"), and the channel did not play. A
# channel with only an id, from the config, still goes that way.
START = "P1"
SR = "https://edge1.sr.se/"
CHANNELS = [
    {"id": 206, "name": "P4 Sjuhärad", "url": SR + "p4sju-mp3-96"},
    {"id": 164, "name": "P3", "url": SR + "p3-mp3-96"},
    {"id": 163, "name": "P2", "url": SR + "p2-mp3-96"},
    {"id": 132, "name": "P1", "url": SR + "p1-mp3-96"},
    {"id": 2755, "name": "Radioapans knattekanal", "url": SR + "knattekanalen-mp3-96"},
    {"name": "Lugna Favoriter", "url": "https://fm03-ice.stream.khz.se/fm03_mp3"},
    {"name": "Bandit Rock", "url": "https://fm02-ice.stream.khz.se/fm02_mp3"},
    {"name": "Yoga Chill", "url": "http://178.32.111.41:8027/stream-128kmp3-YogaChill"},
    {"name": "Nightride FM", "url": "https://stream.nightride.fm/nightride.mp3"},
    {"name": "Sensual Lounge", "url": "https://kathy.torontocast.com:3590/;"},
    {"name": "Radio Art", "url": "https://live.radioart.com/fTantra.mp3"},
]


def stream_url(channel):
    return channel.get("url") or f"https://sverigesradio.se/topsy/direkt/srapi/{channel['id']}.mp3"


def _time(value):
    """'/Date(1793782800000)/' -> '10:20', local time."""
    m = re.search(r"\d+", value or "")
    if not m:
        return ""
    return datetime.datetime.fromtimestamp(int(m.group()) / 1000).strftime("%H:%M")


def parse(data):
    """SR's rightnow answer -> {"now": (title, "10:03–10:38"), "next": (title, "10:40")}."""
    ch = data.get("channel") or {}
    out = {}
    cur = ch.get("currentscheduledepisode")
    if cur:
        out["now"] = (cur.get("title", ""), f"{_time(cur.get('starttimeutc'))}–{_time(cur.get('endtimeutc'))}")
    nxt = ch.get("nextscheduledepisode")
    if nxt:
        out["next"] = (nxt.get("title", ""), _time(nxt.get("starttimeutc")))
    return out


def now_next(channel, timeout=5):
    url = f"https://api.sr.se/api/v2/scheduledepisodes/rightnow?channelid={channel}&format=json"
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return parse(json.load(r))


def image(channel, timeout=5):
    """An SR channel's picture: (bytes, content type)."""
    with urllib.request.urlopen(f"https://api.sr.se/api/v2/channels/{channel}?format=json", timeout=timeout) as r:
        url = json.load(r)["channel"]["image"]
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return r.read(), r.headers.get("Content-Type", "image/jpeg")
