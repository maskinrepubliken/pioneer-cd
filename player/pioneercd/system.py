"""The box itself, from the screen (Inställningar, System): which version of
the player runs, updating it from GitHub, and restarting the screen or the
whole Pi. As Pioneer TV does it: the update is a unit of its own
(system/pioneer-cd-update.service, running system/update.sh as root), so it
survives the restart of the player that it ends with. The polkit rule in
system/pioneer-cd-system.rules lets the player start exactly these things.
"""
import json
import os
import subprocess

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LAST = "/var/lib/pioneer-cd/last-update.json"
UNIT = "pioneer-cd-update.service"


def _git(*args, timeout=30):
    try:
        done = subprocess.run(["git", "-C", REPO, *args], capture_output=True, text=True, timeout=timeout)
        return done.returncode, done.stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return 1, ""


def _systemctl(*args):
    return subprocess.run(["systemctl", *args], capture_output=True, text=True, timeout=20)


def status(fetch=False):
    """{"commit", "date", "subject"} of what runs; "behind": how many commits GitHub is
    ahead (asked anew with fetch, else as last asked); "updating"; and "last": how the
    last update went ({"status": "ok" or "failed", "message", "from", "to", "time"})."""
    _, branch = _git("rev-parse", "--abbrev-ref", "HEAD")
    fetched = _git("fetch", "--quiet", "origin", branch, timeout=40)[0] == 0 if fetch else None
    rc, behind = _git("rev-list", "--count", f"HEAD..origin/{branch}")
    out = {"commit": _git("rev-parse", "--short", "HEAD")[1], "date": _git("log", "-1", "--format=%cs")[1],
           "subject": _git("log", "-1", "--format=%s")[1], "behind": int(behind) if rc == 0 and behind.isdigit() else 0,
           "fetched": fetched, "updating": _systemctl("is-active", UNIT).stdout.strip() in ("active", "activating"),
           "last": None}
    try:
        with open(LAST) as f:
            out["last"] = json.load(f)
    except (OSError, ValueError):
        pass
    return out


def update():
    """Fetches what is new from GitHub and installs it. The player and the screen restart at its end."""
    return _systemctl("start", "--no-block", UNIT).returncode == 0


def restart_screen():
    """The browser on the screen, started anew."""
    return _systemctl("restart", "--no-block", "pioneer-cd-screen.service").returncode == 0


def reboot():
    return _systemctl("reboot").returncode == 0
