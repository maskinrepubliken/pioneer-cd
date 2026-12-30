"""Wi-Fi from the screen (Inställningar, Wifi): the networks in reach, and
joining one. NetworkManager does it, asked through nmcli; the polkit rule in
system/pioneer-cd-network.rules lets the player. A network joined is saved
by NetworkManager and joined again by itself. Passwords are passed on and
never printed.
"""
import json
import re
import socket
import subprocess
import time


def _nmcli(*args, timeout=20):
    return subprocess.run(["nmcli", *args], capture_output=True, text=True, timeout=timeout)


def _fields(line):
    """One line of nmcli -t: fields with : between, a : in a name written \\:."""
    return [f.replace("\\:", ":").replace("\\\\", "\\") for f in re.split(r"(?<!\\):", line)]


def saved():
    """The Wi-Fi networks NetworkManager has saved: {the network's name (SSID): the saved
    connection's name}. The two often differ ("Storken" saved as "Storken surfzon")."""
    out = _nmcli("-t", "-f", "NAME,TYPE", "connection", "show").stdout
    found = {}
    for f in map(_fields, out.splitlines()):
        if len(f) == 2 and f[1] == "802-11-wireless":
            ssid = _nmcli("-g", "802-11-wireless.ssid", "connection", "show", f[0]).stdout.strip()
            found[ssid.replace("\\:", ":") or f[0]] = f[0]
    return found


def networks(rescan=True):
    """The networks in reach, the one in use first, then the saved ones, then by strength:
    [{"ssid", "signal" (0–100), "secure", "saved", "active"}]. A name heard from several
    places is listed once, at its strongest. With rescan the radio listens anew first,
    which takes a few seconds: a phone's hotspot just turned on is not in the old list."""
    if rescan:
        _nmcli("device", "wifi", "rescan")
        time.sleep(4)
    out = _nmcli("-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list", "--rescan", "no").stdout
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


def online():
    """Whether there is a way out to the internet at all (Wi-Fi, or a phone's): a route, not a test of it."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("1.1.1.1", 53))          # UDP: only looks the route up, sends nothing
        return True
    except OSError:
        return False
    finally:
        s.close()


def address():
    """This machine's own address on the network it is on, or None with no network."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("1.1.1.1", 53))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def tailscale():
    """Tailscale here, for the screen: {"address", "on"}; None if there is no Tailscale."""
    try:
        status = json.loads(subprocess.run(["tailscale", "status", "--json"], capture_output=True, timeout=5).stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None
    me = status.get("Self") or {}
    return {"address": next(iter(me.get("TailscaleIPs") or []), ""),
            "on": status.get("BackendState") == "Running" and bool(me.get("Online"))}


def rescan():
    """Has the radio listen anew, and does not wait for it. With no network, NetworkManager
    then joins a saved one it hears by itself: a phone's hotspot just turned on."""
    subprocess.Popen(["nmcli", "device", "wifi", "rescan"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


left = False        # the Wi-Fi was left by hand (leave): nothing is joined by itself until one is joined by hand


def leave():
    """Leaves the Wi-Fi that is joined, and stays off it: for trying the player with no
    network. NetworkManager joins nothing by itself on a device disconnected by hand, and
    neither does auto(), until a network is joined from the screen (or the Pi is restarted)."""
    global left
    for line in _nmcli("-t", "-f", "DEVICE,TYPE", "device").stdout.splitlines():
        device, _, kind = line.partition(":")
        if kind == "wifi":
            left = _nmcli("device", "disconnect", device).returncode == 0 or left
    return left


def auto():
    """Listens anew and, if no Wi-Fi is joined, joins the saved network in reach that is
    preferred (NetworkManager's priority, then the strongest). Returns (the networks, the
    name of the one joined or None)."""
    found = networks(rescan=True)
    if left or any(n["active"] for n in found):
        return found, None
    known = saved()
    def rank(n):
        prio = _nmcli("-g", "connection.autoconnect-priority", "connection", "show", known[n["ssid"]]).stdout.strip()
        return (int(prio) if prio.lstrip("-").isdigit() else 0, n["signal"])
    here = sorted((n for n in found if n["saved"]), key=rank, reverse=True)
    for n in here:
        if connect(n["ssid"]):
            return networks(rescan=False), n["ssid"]
    return found, None


def connect(ssid, password=None):
    """Joins a network: a saved one as it is saved, another with the password (None for an
    open one). True if it is joined. A network that could not be joined is not kept."""
    global left
    left = False
    known = saved()
    if not password and ssid in known:
        return _nmcli("connection", "up", "id", known[ssid], timeout=60).returncode == 0
    args = ["device", "wifi", "connect", ssid] + (["password", password] if password else [])
    ok = _nmcli(*args, timeout=60).returncode == 0
    if not ok:
        for name in set(saved().values()) - set(known.values()):
            _nmcli("connection", "delete", "id", name)      # the wrong password, most likely
    return ok
