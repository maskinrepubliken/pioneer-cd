"""The player behind the screen, with the demo's made-up mpv, volume and library."""
import time

from pioneercd import demo
from pioneercd.app import App, Settings


def player(tmp_path):
    app = App({}, demo.Mpv(), demo.Volume(28), Settings(str(tmp_path / "settings.json")), demo.Phone())
    app.jf = demo.Jellyfin()
    app.fetch_radio = lambda: None
    return app


def test_nothing_plays_at_start(tmp_path):
    assert player(tmp_path).state(0)["playing"] is None


def test_radio_stops_and_starts_but_never_pauses(tmp_path):
    app = player(tmp_path)
    app.do("radio", {"index": 3}, 1)
    assert app.state(1)["playing"]["label"] == "P1" and not app.state(1)["playing"]["paused"]
    app.do("toggle", {}, 2)
    assert app.mpv.props["idle-active"] and app.state(2)["playing"]["paused"]
    app.do("toggle", {}, 3)
    assert not app.state(3)["playing"]["paused"]


def test_step_on_the_radio_changes_channel_round(tmp_path):
    app = player(tmp_path)
    app.do("radio", {"index": 0}, 1)
    app.do("step", {"delta": -1}, 2)
    assert app.channel == len(app.channels) - 1


def test_a_library_list_is_played_by_its_name(tmp_path):
    app = player(tmp_path)
    page = app.library("album", "a0")
    assert page["rows"][0] == {"num": 1, "label": "Come Together", "value": "3:00"}
    app.do("play", {"list": page["play"], "index": 2}, 1)
    playing = app.state(1)["playing"]
    assert (playing["source"], playing["label"], playing["title"]) == ("library", "3 av 8", "Maxwell's Silver Hammer")


def test_minns_and_forget(tmp_path):
    app = player(tmp_path)
    app.do("radio", {"index": 3}, 1)
    app.do("like", {}, 2)
    assert app.state(2)["playing"]["liked"] and (tmp_path / "inkorg.jsonl").read_text().count("\n") == 1
    app.do("like", {}, 3)
    assert not app.state(3)["playing"]["liked"] and (tmp_path / "inkorg.jsonl").read_text() == ""


def test_volume_stops_at_the_cap(tmp_path):
    app = player(tmp_path)
    app.settings.values["volume_cap"] = 60
    app.do("volume", {"level": 99}, 1)
    assert app.volume.level == 60


def test_asleep_the_first_touch_only_wakes(tmp_path):
    app = player(tmp_path)
    app.do("sleep", {}, 1)
    app.do("radio", {"index": 0}, 2)
    assert not app.asleep and app.state(2)["playing"] is None


def test_unknown_action_is_refused(tmp_path):
    app = player(tmp_path)
    try:
        app.do("lock", {}, time.monotonic())
    except ValueError:
        return
    assert False


def test_what_comes_after_is_in_the_state(tmp_path):
    app = player(tmp_path)
    page = app.library("album", "a0")
    app.do("play", {"list": page["play"], "index": 6}, 1)
    assert [q["title"] for q in app.state(1)["playing"]["queue"]] == ["Because"]


def test_brightness_is_kept_and_never_off(tmp_path):
    app = player(tmp_path)
    for _ in range(15):
        app.do("brightness", {"delta": -10}, 1)
    assert app.settings["brightness"] == 10
    assert Settings(str(tmp_path / "settings.json"))["brightness"] == 10


def test_the_screen_rests_while_it_plays_and_sleeps_when_it_does_not(tmp_path):
    app = player(tmp_path)
    app.last_press = 0
    app.do("radio", {"index": 3}, 0)
    app.tick(601)
    assert app.resting and not app.asleep           # ten minutes without a touch, and the radio plays
    app.do("toggle", {}, 602)                       # the first touch only wakes
    assert not app.resting and not app.state(602)["playing"]["paused"]
    app.do("toggle", {}, 603)                       # stopped
    app.tick(1300)
    assert app.asleep and not app.resting


def test_the_shortest_wait_is_twelve_seconds(tmp_path):
    app = player(tmp_path)
    for _ in range(12):
        app.do("sleep_after", {"delta": -1}, 1)
    assert app.settings["sleep_seconds"] == 12
    app.do("sleep_after", {"delta": 1}, 2)
    assert app.settings["sleep_seconds"] == 36
    app.tick(40)
    assert app.asleep


def test_a_function_off_stops_and_does_nothing(tmp_path):
    app = player(tmp_path)
    app.do("radio", {"index": 3}, 1)
    app.do("show", {"source": "radio"}, 2)
    assert app.state(2)["playing"] is None and not app.state(2)["shown"]["radio"]
    try:
        app.do("radio", {"index": 3}, 3)
        assert False
    except ValueError:
        pass
    app.do("show", {"source": "radio"}, 4)
    app.do("radio", {"index": 3}, 5)
    assert app.state(5)["playing"]["label"] == "P1"


def test_the_power_button_rests_while_it_plays(tmp_path):
    app = player(tmp_path)
    app.do("radio", {"index": 3}, 1)
    app.do("sleep", {}, 2)
    assert app.resting and not app.asleep
    app.do("touch", {}, 3)
    app.do("toggle", {}, 4)
    app.do("sleep", {}, 5)
    assert app.asleep and not app.resting


def test_held_a_mode_is_turned_off(tmp_path):
    app = player(tmp_path)
    app.do("radio", {"index": 3}, 1)
    app.do("timer", {}, 2)
    app.do("like", {}, 3)
    app.do("timer", {"off": True}, 4)
    app.do("like", {"off": True}, 5)
    app.do("like", {"off": True}, 6)        # off stays off
    state = app.state(6)
    assert state["options"]["timer"] == 0 and not state["playing"]["liked"]


def test_all_of_an_artist_plays_from_the_list(tmp_path):
    app = player(tmp_path)
    app.play_item("artist", "Joni Mitchell", title="Joni Mitchell")
    playing = app.state(1)["playing"]
    assert (playing["label"], playing["subtitle"], playing["list"]) == ("1 av 16", "Joni Mitchell", "Joni Mitchell")


def test_the_way_in_is_told_back(tmp_path):
    app = player(tmp_path)
    page = app.library("album", "a0")
    app.do("play", {"list": page["play"], "index": 0, "title": "Abbey Road", "via": "albums"}, 1)
    assert app.state(1)["playing"]["via"] == "albums"


def synced(tmp_path):
    """A player with a disk (a folder), synced from the made-up library."""
    from pioneercd import disk
    app = player(tmp_path)
    app.server = True
    app.disk = disk.Disk(str(tmp_path / "disk"), app.jf, None, app.before_sync)
    app.disk.extra = app.ripper.local_albums
    (tmp_path / "disk").mkdir()
    app.disk.start()
    for _ in range(200):
        if not app.disk.status["running"]:
            break
        time.sleep(0.05)
    assert not app.disk.status["error"] and not app.disk.status["running"]
    return app


def test_a_sync_copies_the_library_to_the_disk(tmp_path):
    app = synced(tmp_path)
    sums = app.disk.summary()
    assert sums["tracks"] == sums["have"] > 0 and app.disk.ready()
    assert app.disk.status["checked"]["tracks"] == 0


def test_with_no_server_the_library_is_the_disks(tmp_path):
    app = synced(tmp_path)
    app.server, app.jf = False, None            # no network, no Jellyfin at all
    albums = app.library("albums")["rows"]
    assert any(r["label"] == "Abbey Road" for r in albums)
    road = next(r for r in albums if r["label"] == "Abbey Road")
    page = app.library("album", road["open"].split("/")[1])
    assert page["rows"][0]["label"] == "Come Together"
    app.do("play", {"list": page["play"], "index": 0}, 1)
    assert app.state(1)["playing"]["title"] == "Come Together"
    assert app.mpv.urls[0].startswith(str(tmp_path / "disk"))       # played from its file on the disk


def test_a_play_with_no_server_waits_and_is_sent_later(tmp_path):
    app = synced(tmp_path)
    app.server = False
    page = app.library("album", "a0")
    app.do("play", {"list": page["play"], "index": 0}, 1)
    app.mpv.props.update({"time-pos": 200, "duration": 215})
    app.count_play()
    for _ in range(100):
        if app.sync_state()["plays"]:
            break
        time.sleep(0.02)
    assert app.sync_state()["plays"] == 1
    assert [r["label"] for r in app.library("recent")["rows"]][:1] == ["Come Together"]
    sent = []
    app.jf.mark_played = lambda track, when=None: sent.append((track["Id"], when))
    app.server = True
    app.send_plays()
    assert len(sent) == 1 and sent[0][1] and app.sync_state()["plays"] == 0


def test_a_disc_saved_here_is_in_the_library_until_the_server_has_it(tmp_path):
    import json
    app = synced(tmp_path)
    folder = tmp_path / "cd-rips" / "disc1" / "Okänd artist" / "Skiva 1"
    folder.mkdir(parents=True)
    (folder / "01 Spår 1.mp3").write_bytes(b"x")
    (tmp_path / "cd-rips" / "disc1" / "saved.json").write_text(json.dumps({
        "discid": "disc1", "folders": ["Okänd artist", "Skiva 1"], "title": "Skiva 1", "artist": "", "year": "",
        "named": False, "saved": "2026-12-30T12:00:00+0100",
        "tracks": [{"number": 1, "title": "Spår 1", "artist": "", "seconds": 180, "file": "01 Spår 1.mp3"}]}))
    albums = app.library("albums")["rows"]
    mine = next(r for r in albums if r["label"] == "Skiva 1")
    page = app.library("album", mine["open"].split("/")[1])
    app.do("play", {"list": page["play"], "index": 0}, 1)
    assert app.mpv.urls == [str(folder / "01 Spår 1.mp3")]
    assert app.ripper.state_of("disc1") == "sparad" and app.ripper.waiting() == []      # no server set to send to
    assert [r["label"] for r in app.library("added")["rows"]][0] == "Skiva 1"


def test_a_disk_plugged_in_later_is_read(tmp_path):
    import shutil
    app = synced(tmp_path)
    shutil.move(str(tmp_path / "disk"), str(tmp_path / "away"))        # the disk is pulled out
    assert not app.disk.summary()["there"] and not app.disk.ready()
    app.disk.index, app.disk.have = None, set()                         # as a player started without it
    shutil.move(str(tmp_path / "away"), str(tmp_path / "disk"))        # and plugged in again
    sums = app.disk.summary()
    assert sums["there"] and sums["tracks"] == sums["have"] > 0 and app.disk.ready()
