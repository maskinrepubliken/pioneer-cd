"""The touch screen's light (the official 7" display, on DSI).

The picture and the touches are the browser's (system/pioneer-cd-screen.service);
this is only the backlight, through /sys/class/backlight: its level, and off
while the player sleeps. Writing there takes the video group
(system/pioneer-cd-backlight.rules). With no screen found, nothing happens.
"""
import glob
import os


class Screen:
    def __init__(self):
        found = glob.glob("/sys/class/backlight/*")
        self.dir = found[0] if found else None
        self.max = 255
        if self.dir:
            try:
                with open(os.path.join(self.dir, "max_brightness")) as f:
                    self.max = int(f.read())
            except (OSError, ValueError):
                pass
        else:
            print("screen: no backlight found", flush=True)

    def _write(self, name, value):
        try:
            with open(os.path.join(self.dir, name), "w") as f:
                f.write(str(value))
        except OSError as e:
            print("screen:", name, repr(e), flush=True)

    def light(self, percent):
        """0 is off; else the level, 1 to 100."""
        if not self.dir:
            return
        if percent <= 0:
            self._write("bl_power", 1)          # 1 is off, 0 is on
            return
        self._write("brightness", max(1, round(self.max * min(100, percent) / 100)))
        self._write("bl_power", 0)
