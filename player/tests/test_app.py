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
