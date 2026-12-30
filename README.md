# Pioneer CD

A music player for a Raspberry Pi 4 with a 7" touch screen: CDs from a USB drive, a Jellyfin
library, radio and Bluetooth from a phone, played into the pick-up input of an old radio. It was
built to stand in a teak shelf beside a Philips B4X92A from 1959, and can look like it.

It grew out of Pioneer CD, the same player on a tiny screen with a joystick, which is kept as the
release [v1.0.0](https://github.com/maskinrepubliken/pioneer-cd/releases/tag/v1.0.0).

## Part of the pioneer series

This is a pioneer project from Maskinrepubliken. Pioneer projects are small programs that run on a Raspberry Pi, each built for one specific place and purpose. They are open source, so you can read, change and run the code yourself. The code is kept small and plainly structured, which makes it easy to adapt, with or without AI tools. Treat it as a starting point for your own setup, not a finished product.

## What it does

- **CD**: a disc put in plays at once. Its tracks are named from MusicBrainz or the disc's own
  CD-Text. Spara skivan saves it as MP3 and sends it to the Jellyfin server.
- **Bibliotek**: Jellyfin's playlists, albums and artists, and three suggestions (often played,
  recently played, new). An album, a playlist or an artist plays straight from its list, from the
  start or shuffled.
- **Radio**: Sveriges Radio's channels with what is on now and next, and other stations by their
  stream's address.
- **Blåtand**: the player as a speaker for a phone.
- **Spelas nu**: the cover, what plays and what comes after, ten seconds back and on, Minns (keeps
  what plays in an inbox), Blanda, Upprepa and a sleep timer.
- While it plays the screen does not go dark but rests: the cover and the player's name.
- **No network needed**: with a disk of its own the player keeps a copy of the whole library,
  and plays, browses, counts plays and saves CDs with no internet at all.

## Hardware

- Raspberry Pi 4 with Raspberry Pi OS Lite (64-bit, Trixie)
- the official Raspberry Pi Touch Display, 7", 800×480 (the first one, not the Touch Display 2)
- a USB DVD drive (a laptop drive in a USB–SATA case)
- a USB disk for a copy of the library (optional; here a 250 GB SSD)
- sound out of the Pi's own headphone jack, or a USB sound card if one is plugged in
- one 12 V power supply, with two step-down converters to 5 V: one for the Pi, one for the drive

Every connection, the power wiring and how to check it, with drawings:
[docs/hardware.md](docs/hardware.md).

## Getting started

On the Pi, as the user `pi`:

```sh
git clone https://github.com/maskinrepubliken/pioneer-cd.git
cd pioneer-cd
sudo system/install.sh
```

Then put Jellyfin's address and an API key (Jellyfin: Dashboard → API Keys) in
`/etc/pioneer-cd/config.toml` and `sudo systemctl restart pioneer-cd`. Logs:
`journalctl -u pioneer-cd -u pioneer-cd-screen -f`.

To see and work on the screen without a Pi, on any computer with Python 3:

```sh
cd player
python3 -m pioneercd.demo        # then open http://127.0.0.1:8080/ in a browser, 800×480
```

It runs the real player and page with a made-up drive, library, phone and Wi-Fi.

The repository, the service and its folders are still named pioneer-cd, so that a Pi that ran
Pioneer CD updates in place.

## How it is put together

- `player/pioneercd/` is a Python service (`pioneer-cd.service`): `app.py` is the player (what
  plays, and what a touch does), `mpv.py` steers mpv, which plays everything but a phone's sound,
  and `cd.py`, `rip.py`, `jellyfin.py`, `radio.py`, `bluetooth.py`, `wifi.py`, `disk.py` (the
  library on a disk) and `system.py` (updates and restarts) are one thing each.
- The screen is a web page, `player/pioneercd/web/`, served by `web.py` to this machine only. The
  player sends its state to the page whenever it changes, and the page posts what is touched.
  The page decides nothing.
- `system/pioneer-cd-screen.service` shows the page: cage, a compositor for one program, with
  Chromium full screen. No pointer is drawn, and none of Chromium's own bubbles.
- `system/` has the rest of the setup: sound (`asound.conf`), Bluetooth, and three polkit rules
  and a udev rule that let the player do exactly what it otherwise could not: join Wi-Fi
  networks, set the screen's backlight, restart the service that plays a phone's sound, and
  update or restart the box from the screen.

## The screen

Home is a tile for every way in: CD, the library's lists, Blåtand and Radio. The column at the
left has back (the home button when that is where back goes; held, it always goes home), the
cover of what plays, which opens Spelas nu, and play and pause. The settings are under the home
button on the home page, and the power button at the foot rests the screen, or darkens it when
nothing plays.

Inställningar has three parts:

- **Wifi**: the networks in reach, and joining one, its password typed on the screen. Saved
  networks are first, so a phone's hotspot is two touches away.
- **Konfiguration**: the volume, mono sound, the screen's brightness, when it goes dark, which
  way up the picture is (for a screen mounted upside down), the look, the Bluetooth name, and
  which functions are on. A function turned off is off: it is not on the home page, what it
  played stops, and with Blåtand off the Bluetooth radio is off.

- **System**: the version that runs, updating it from GitHub (as Pioneer TV does: fetched and
  installed by a unit of its own), and restarting the screen's browser or the Pi.

What is set there is kept in `/var/lib/pioneer-cd/settings.json`. The volume cap and the
Bluetooth boost are set only in the config's `[player]` table.

### The look

The page is on Maskinrepubliken's design system, as Pioneer TV's pages are: its tokens,
typefaces and line icons, a column of round buttons, cards with a line for an edge, capsule
buttons, no shadows and nothing that moves. Three looks, chosen under Konfiguration:

- **Papper** and **Bläck**: the design system's light and dark themes.
- **Philips**: black, in the colours and the two typefaces of the radio it stands beside, taken
  from photographs of it (`web/philips.css`): the cream of the dial's lettering, the ivory of
  its push-buttons where the design system has ochre, the needle's red, and, while something
  plays, a glow like the lamp behind the dial.

## With no network

The player was built to stand where there is no permanent Wi-Fi. What works without one:

| | With no network |
|---|---|
| Bibliotek | all of it, from the disk: browsing, playing, the suggestions |
| CD | plays and is saved; named from the disc itself (CD-Text) or as Spår 1, 2, … |
| Blåtand | as ever |
| Radio | no: its tile is grey and says Inget internet |
| Plays | counted on the disk, and told to Jellyfin when it next answers |
| A saved CD | in the library at once, and sent to the server by the next sync |

The screen says it quietly: the settings button on the home page has a mark, and Inställningar,
System tells what waits to be sent. There are no error boxes.

**Wi-Fi in a hurry.** Inställningar opens on Wifi, looks for networks and joins a saved one in
reach. With no network at all the player listens every twenty seconds and joins the saved network
in reach that is preferred, so a phone's hotspot that is turned on is joined with nothing
touched, and so is one in reach when the Pi starts. Which is preferred is NetworkManager's
own setting: `nmcli connection modify "<name>" connection.autoconnect-priority 20
connection.autoconnect-retries 0` puts a network first and has it tried for ever.

### The disk

A USB disk with an ext4 file system labelled `PICKUP` is mounted at `/mnt/pickup` by
`install.sh` (the Pi starts without it too). To make one, with everything on it lost:

```sh
sudo mkfs.ext4 -L PICKUP /dev/sdX1
sudo system/install.sh
```

`player/pioneercd/disk.py` keeps on it every track's file as the server has it
(`music/<two letters>/<track id>.<kind>`), `index.json` (tracks, albums, artists and playlists as
Jellyfin told them) and `plays.json` (the plays counted here). With a synced disk the library on
the screen **is the disk's**, the same with a network and without: what is new on the server
comes with the next sync.

### Synk

The Synk page is under the settings button on the home page, while the server answers. A sync
is started by hand, and first tells what it would fetch and how much: the server can be reached
from anywhere, and over a phone's network a sync could cost gigabytes. It then

1. tells Jellyfin of the plays counted with no network,
2. sends the CDs saved here (a disc saved with only its own names is first looked up again,
   and its files named anew),
3. fetches the index and the tracks that are missing,
4. keeps every cover, and removes the files of tracks the server no longer has.

A sync cut off by a restart or a power cut goes on by itself when the server next answers.

The server is reached at its Tailscale address, which works from anywhere. Inställningar,
Wifi tells, at the bottom, whether it answers there, and the player's own addresses.

## The page from another device

The page is served to the Pi itself only. With more addresses in `[web] host` (say the Pi's
Tailscale address) other devices can open it, at `http://<the Pi>:8080/`, with no password. There
it is a remote control: the pointer shows, and the picture is not turned with Skärmens håll.

## Sound

`system/asound.conf` puts a volume control of the player's own, "Pioneer", in front of the
sound card. The volume is a number from 0 to 100, set to 27·log10(n/100) dB: 28 is −15 dB.
install.sh puts the card's name into that file: a USB sound card if one is plugged in, else the
Pi's headphone jack, which is played to straight (under dmix it stalled).

**Mono** mixes left and right into one and sends it out on both channels, for an amplifier with
one channel. It applies to mpv at once and to a phone's sound when that service has restarted.

`speaker-test -c 2 -t wav` says "Front Left" and "Front Right" in turn.

## The CD drive

The player reads the disc's table of contents (libdiscid), plays it with mpv (`cdda://`) and
names the tracks from, in turn: its own file for the disc, `/var/lib/pioneer-cd/cd/<disc id>.json`,
which can be written by hand; MusicBrainz, by the disc's id, the tracks' lengths or the barcode;
the disc's own CD-Text; or Spår 1, 2, …. A disc starts on what is known at once, and
MusicBrainz's names come after.

A disc put in plays: another than the last one, or the same one taken out and put back. The
tray opens from the screen (Mata ut on the CD page, or a touch on the CD tile when it is empty).

Spinning up, a laptop drive draws more than the Pi 4's USB ports give, and the ports cut out
(`over-current change` in `dmesg`). The drive case's second USB plug goes to a 5 V supply of its
own: see [docs/hardware.md](docs/hardware.md#power).

## Saving a CD

Spara skivan, on the CD page, saves the disc as MP3 (320 kbit/s, ID3v2.3) on the Pi, with no
network needed. It is in the player's own library at once, and the next sync sends it into
Jellyfin. The drive reads one place at a time, so the disc is saved only while it does not
play: cdparanoia is stopped while the disc plays and goes on when it is paused or done. The files
are in `/var/lib/pioneer-cd/cd-rips/<disc id>/<artist>/<album>/`. Sent, the album goes as a
tar stream over ssh to the server named in `[upload]`, with a key of the Pi's own that the server
lets do one thing only, in `~/.ssh/authorized_keys` there:

    restrict,command="cd '/path/to/Music/Pioneer CD' && exec /usr/bin/tar -xf - --no-same-owner" ssh-ed25519 … pioneer-cd upload

and Jellyfin is told the folder is new. A cover goes with it, as folder.jpg and embedded in the
MP3s: `/var/lib/pioneer-cd/cd/<disc id>.jpg` if there is one, or the front from the Cover Art
Archive. Jellyfin has no API to upload music: it reads folders on its server.

## Internet

Wi-Fi is NetworkManager's, joined from the screen (see With no network). Without Wi-Fi the
player also asks, once a minute, for the internet of a phone connected over Bluetooth, if the
phone shares it.

## Power cuts

A power cut right after an install once left every file just written empty, the systemd unit
too. `install.sh` syncs before it starts the services, and the player writes its settings beside
the old file and renames it over. If it happens again:
`find /home/pi/pioneer-cd /etc/pioneer-cd -size 0`, then clone and install again.

## License

MIT, see [LICENSE](LICENSE). The typefaces in `player/pioneercd/web/fonts/` are under the SIL
Open Font License (see `OFL.txt` there).
