"""Pioneer Pickup: python3 -m pioneercd

Reads /etc/pioneer-cd/config.toml (see config.example.toml), keeps its own
settings in $STATE_DIRECTORY (systemd's StateDirectory) and mpv's socket in
$RUNTIME_DIRECTORY. The screen is a web page: see web.py.
"""
import os
import time
import tomllib

from . import cd, web
from .app import App, Settings, Volume
from .mpv import Mpv
from .screen import Screen

CONFIG = os.environ.get("PIONEERCD_CONFIG", "/etc/pioneer-cd/config.toml")


def main():
    try:
        with open(CONFIG, "rb") as f:
            config = tomllib.load(f)
    except FileNotFoundError:
        config = {}
    state = os.environ.get("STATE_DIRECTORY", os.path.expanduser("~/.local/state/pioneer-cd"))
    run = os.environ.get("RUNTIME_DIRECTORY", "/tmp")

    settings = Settings(os.path.join(state, "settings.json"), config.get("player"))
    screen = Screen()
    screen.light(settings["brightness"])
    volume = Volume(min(settings["volume"], settings["volume_cap"]))
    try:
        from .bluetooth import Bluetooth
        bt = Bluetooth(settings["bluetooth_name"])
        bt.visible(False)
    except Exception as e:          # no adapter, or BlueZ not running: Blåtand says so
        print("bluetooth:", repr(e), flush=True)
        bt = None
    app = App(config, Mpv(os.path.join(run, "mpv.sock")), volume, settings, bt, screen)
    cd.watch(app.disc_changed)
    app.watch_server()
    app.warm()
    served = config.get("web", {})
    web.serve(app, served.get("host", "127.0.0.1"), served.get("port", 8080))
    while True:
        with app.lock:
            app.tick(time.monotonic())
        time.sleep(0.1)


if __name__ == "__main__":
    main()
