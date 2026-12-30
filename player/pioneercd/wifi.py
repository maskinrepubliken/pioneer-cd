"""Wi-Fi from the screen (Inställningar, Wifi): the networks in reach, and
joining one. NetworkManager does it, asked through nmcli; the polkit rule in
system/pioneer-cd-network.rules lets the player. A network joined is saved
by NetworkManager and joined again by itself. Passwords are passed on and
never printed.
"""
import re
import subprocess


def _nmcli(*args, timeout=20):
    return subprocess.run(["nmcli", *args], capture_output=True, text=True, timeout=timeout)


def _fields(line):
    """One line of nmcli -t: fields with : between, a : in a name written \\:."""
    return [f.replace("\\:", ":").replace("\\\\", "\\") for f in re.split(r"(?<!\\):", line)]


def saved():
    """The names of the Wi-Fi networks NetworkManager has saved."""
    out = _nmcli("-t", "-f", "NAME,TYPE", "connection", "show").stdout
    return {f[0] for f in map(_fields, out.splitlines()) if len(f) == 2 and f[1] == "802-11-wireless"}


def networks(rescan=True):
    """The networks in reach, the one in use first, then the saved ones, then by strength:
    [{"ssid", "signal" (0–100), "secure", "saved", "active"}]. A name heard from several
    places is listed once, at its strongest."""
    out = _nmcli("-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list",
                 "--rescan", "yes" if rescan else "no", timeout=30).stdout
    known, found = saved(), {}
    for f in map(_fields, out.splitlines()):
        if len(f) != 4 or not f[1]:
            continue                    # a hidden network has no name to show
        net = {"ssid": f[1], "signal": int(f[2] or 0), "secure": f[3] not in ("", "--"),
               "saved": f[1] in known, "active": f[0] == "*"}
        old = found.get(net["ssid"])
        if not old or net["active"] or (net["signal"] > old["signal"] and not old["active"]):
            found[net["ssid"]] = net
    return sorted(found.values(), key=lambda n: (not n["active"], not n["saved"], -n["signal"], n["ssid"].lower()))


def connect(ssid, password=None):
    """Joins a network: a saved one as it is saved, another with the password (None for an
    open one). True if it is joined. A network that could not be joined is not kept."""
    if not password and ssid in saved():
        return _nmcli("connection", "up", "id", ssid, timeout=60).returncode == 0
    args = ["device", "wifi", "connect", ssid] + (["password", password] if password else [])
    before = saved()
    ok = _nmcli(*args, timeout=60).returncode == 0
    if not ok and ssid in saved() - before:
        _nmcli("connection", "delete", "id", ssid)      # the wrong password, most likely
    return ok
