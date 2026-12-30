# Pioneer CD: the hardware

Everything needed to build the player again: the parts, how they connect, how the power is
wired, and how to check each step. The software side is in the [README](../README.md).

**Unplug the power adapter before you connect or move anything.** Shut the Pi down first
(`sudo poweroff`, then wait for the green light to stop blinking).

![What connects to what](overview.svg)

## Parts

| Part | What it is here | Notes |
|---|---|---|
| Raspberry Pi 4 | the player | Raspberry Pi OS Lite, 64-bit, Trixie. Never overclocked. |
| Raspberry Pi Touch Display, 7" | screen and touch | the first official one: 800×480, on the DSI port. Not the Touch Display 2, which needs other settings. |
| Display ribbon cable (DSI) | picture and touch, display to Pi | flat cable, 15 leads, 1.0 mm apart (about 16 mm wide), contacts on the same side at both ends. It breaks easily: keep a spare |
| Laptop DVD drive in a USB–SATA case | CD | The case has two USB plugs: data and extra power |
| USB SSD, 250 GB (Samsung T1) | a copy of the library | optional: for playing with no network. ext4, labelled `PICKUP` (see the README). Takes its power from the Pi |
| Power adapter, 12 V 3.33 A (40 W) | all power | |
| DC jack (female) with screw terminal | 12 V onto wires | + and − marked on the terminal |
| 2 lever connectors (Wago, 3 openings) | joins the wires | one for plus, one for minus |
| Fuse holder + fuse, 2.5 A slow | on plus, in front of everything | if it goes when a disc starts, a 3.15 A slow one |
| Converter A: 12 → 5 V, 5 A, USB-C | powers the Pi, and through it the display | |
| Converter B: 12 → 5 V, 3 A, USB-A | powers the drive | sealed "12 V to USB" type with two bare input wires (8–35 V in) |
| 2 jumper wires, female–female | 5 V and ground to the display | |
| Audio cable, 3.5 mm | sound out | from the Pi's headphone jack to the radio's pick-up input |
| Red and black wire, about 0.75 mm² | 12 V wiring | red is always plus, black always minus |

A USB sound card is optional: plugged in when the player is installed, it is used in place of
the Pi's own jack (see the README, Sound).

## Display

![Display wiring](screen.svg)

One ribbon cable and two wires:

1. The **ribbon cable** goes from the display's board to the Pi's port marked **DISPLAY**, on
   the short side by the SD card. Pull the connector's clip up, push the cable straight in with
   its bare contacts towards the connector's metal pins, and press the clip down. The CAMERA
   port, between HDMI and the audio jack, looks the same and is the wrong one.
2. A **red wire** from the display board's **5V** to the Pi's **pin 2**, and a **black wire**
   from **GND** to **pin 6**. The board's SCL and SDA pins stay empty.

The ribbon carries everything but the power: the picture, the touches and the backlight's
orders. There is no other way in to this display, so a broken ribbon is a dark, deaf screen.
It is the part that breaks when the case is worked on: do not fold it sharply, and take it out
of its connectors (clip up first) before the display and the Pi are moved apart. A new one is
sold as a Raspberry Pi display cable, DSI cable 15 pin; the cables for the Pi Zero and Pi 5
(22 leads at one end) do not fit.

Pin 1 of the Pi's header is at the end away from the USB ports; the even pins are the row at
the board's edge. A wrong pin can destroy the display: check red and black once more before
the power goes in.

### Checking the display

The Pi needs nothing set: Raspberry Pi OS has `dtoverlay=vc4-kms-v3d` and
`display_auto_detect=1` in `/boot/firmware/config.txt` already.

```sh
cat /sys/class/drm/card*-DSI-1/status        # connected
grep -A4 ft5x06 /proc/bus/input/devices      # the touch panel
vcgencmd get_throttled                       # throttled=0x0: the power is enough
```

No `DSI-1`: reseat the ribbon at both ends, check the two wires, and start the Pi again. The Pi
looks for the display through the ribbon when it starts, and finds nothing whether the ribbon
or the power is at fault. To tell which, measure with a multimeter between **5V** and **GND**
on the display's board with the Pi running: about 5 V there, and it is the ribbon.

Without the display the player runs as ever. Its page can be opened from another device, if
`[web] host` in the config lists an address that device can reach (see `config.example.toml`):
there it is a remote control, with a pointer and never turned upside down.
Stripes, or `edt_ft5x06 … Unable to fetch data` in `dmesg`, with anything other than
`throttled=0x0`: the power is too weak.

A picture upside down in its case is turned on the screen itself: Inställningar,
Konfiguration, Skärmens håll. The touches turn with it.

## Power

![Power wiring](power.svg)

One 12 V adapter feeds everything:

1. The adapter goes into the **DC jack** with screw terminal.
2. From the DC jack's **+** a red wire goes through the **fuse** into the **plus Wago**; from
   its **−** a black wire goes into the **minus Wago**.
3. Out of the **plus Wago** come two red wires, to **IN +** on **converter A** (the Pi's) and
   on **converter B** (the drive's).
4. Out of the **minus Wago** come two black wires, to **IN −** on each converter.
5. Converter A's USB-C goes into the Pi's power input. The display takes its power from the Pi.
6. Converter B's USB-A takes the drive case's **second USB plug** (the one for power). The
   case's **first USB plug** (data) goes into one of the Pi's USB ports.
7. The **SSD** goes, by its one cable, into a blue (USB 3) port on the Pi, and is powered from
   there.

On the bench the same thing can be had with two cables and no wiring: the Pi's own USB-C
charger for the Pi, and any USB charger for the drive's power plug.

### Why it is wired this way

- **The drive needs a supply of its own.** Spinning up, it draws more than the Pi 4's USB
  ports give (1.2 A between all four, a limit in the hardware). On the Pi alone the ports cut out
  again and again (`over-current change` in `dmesg`). Both of the drive's plugs in the Pi is no
  way round it: the 1.2 A is for all the ports together. Tried: without its own supply the
  drive does not start.
- **The SSD is on the Pi.** It asks for up to 0.9 A, which leaves room only because the drive
  takes its power elsewhere. A whole sync of 65 GB ran on it with no under-voltage.
- **Nothing is plugged in or pulled out of the USB ports while the player runs.** Pulling the
  drive's plug once made the Pi cut all its ports for a moment (`over-current change` on every
  port), and the SSD was gone in the middle of a sync. Nothing on it was lost, but it came back
  under another name and had to be mounted again (`sudo systemctl restart mnt-pickup.automount`,
  after stopping the player). Built in, with every plug fixed, this does not happen.
- **The fuse is on plus, in front of everything.** The adapter limits its own current if
  something shorts, so a fuse is not strictly needed; where it is, it covers both branches and
  all the wiring. The peak below is close to its 2.5 A, but a slow fuse bears a short peak. If
  it goes when a disc starts, take a 3.15 A slow one.
- **A lever connector joins everything put into it.** The plus Wago holds only plus wires, the
  minus Wago only minus. Each wire is stripped about 1 cm, goes in as bare copper only, with
  the lever up, and the lever is shut all the way; a tug tells whether it holds. A wire whose
  insulation is caught in the clamp looks right and carries nothing: that kept the Pi dark
  here once.

### Power budget

Rough figures at 12 V:

| Load | Typical | Peak |
|---|---|---|
| Pi 4 with the display and the SSD (through converter A) | 0.7 A | 1.5 A |
| CD drive (through converter B) | 0.3 A playing | about 1 A spinning up |
| **Total** | **about 1 A** | **about 2.5 A** |

The 3.33 A adapter has room to spare.

### Checking the wiring with a multimeter

Before anything is plugged into the converters:

1. Set the multimeter to DC volts (V⎓, the 20 V range if it has ranges).
2. Plug the adapter in.
3. Black probe on **IN −**, red probe on **IN +**, on each converter in turn: both should read
   about 12 V. A minus sign means plus and minus are swapped. Unplug and swap them.
4. Optionally, measure the converters' outputs: about 5.1 V each.
5. Unplug the adapter, then connect the Pi and the drive.

Lever connectors are hard to reach with a probe; measure on the converters' input screws or
wires instead.

## Sound

The sound comes out of the Pi's **headphone jack** (3.5 mm), at line level, and needs an
amplifier. This player was built to feed the **pick-up (PU) input of an old radio**, here a
Philips B4X92A, which is its amplifier and its speaker:

- a cable from the Pi's jack to the radio's pick-up sockets; the plugs depend on the radio,
- the radio switched to PU,
- **Mono-ljud** on (Inställningar, Konfiguration): the radio has one channel, and with mono on
  left and right are mixed, so either channel of the cable carries everything.

**Before connecting anything to an old radio, know what kind it is.** Some sets of that age have
no mains transformer, and their chassis, with the pick-up sockets, can be at mains voltage. Such
a set must not be connected to anything without an isolating transformer. If you cannot tell,
ask someone who repairs them.

The volume is set on the screen and, after it, with the radio's own knob. The highest the
screen's goes is `volume_cap` in the config: 100, all the jack gives, is what the radio's
input wants here (at 60 it was half of what was needed).

Check: `speaker-test -c 2 -t wav` says "Front Left" and "Front Right"; with mono on, both come
out of the one speaker.

## CD drive

- **Data plug** → a USB port on the Pi.
- **Power plug** (the case's second USB plug) → converter B's USB-A.
- It shows up as `/dev/sr0`. `dmesg` should show the drive once and no `over-current change`
  lines.
- The tray opens from the screen. A laptop drive has no motor to shut it: that is by hand.

## The Pi's ports, all together

| Port | What goes in |
|---|---|
| USB-C (power) | converter A |
| DISPLAY (DSI) | the display's ribbon |
| GPIO pins 2 and 6 | 5 V and ground to the display |
| Headphone jack | the cable to the amplifier |
| USB port | CD drive, data plug |
| USB port (a blue one) | the SSD |
| Wi-Fi, Bluetooth (built in) | networks; a phone's sound and hotspot |

The HDMI ports are not used.

## Troubleshooting

| What you see | Likely cause |
|---|---|
| The drive drops out when a disc spins up | the drive's power plug is in the Pi, not converter B |
| Nothing at all | fuse blown; a wire not making contact in a Wago (strip it again); or plus and minus swapped at the DC jack. Measure 12 V at the DC jack, then at converter A's IN |
| Too quiet at full volume | `volume_cap` in the config is below 100 |
| Screen dark, the Pi runs | the ribbon (loose, or broken), or the 5 V and ground wires: see Checking the display |
| Picture, but no touch | the ribbon is not fully in |
| A pointer in the middle of the screen | install.sh was not run to its end (it writes the invisible cursor theme) |
| No sound | the radio is not on PU; or the volume on the screen; or a USB sound card was unplugged after the install (run install.sh again) |
| Sound from one side only, or thin | Mono-ljud is off |
| Hum | the audio cable runs along the 12 V wires; move it apart |
| The disk drops out when the CD spins up, or when a USB plug is moved | the Pi cut its ports for over-current (`dmesg`): the drive's power plug belongs in converter B, and no plug is moved while it runs. Then stop the player and mount the disk again |
| Synk says Disken försvann | the same: the disk dropped out during a sync. Mounted again, the sync goes on by itself |
| Synk says Ingen disk | the disk is not plugged in, or not labelled `PICKUP`; `lsblk -o NAME,LABEL` |
