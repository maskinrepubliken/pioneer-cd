# Pioneer Pickup: the hardware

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
| Laptop DVD drive in a USB–SATA case | CD | The case has two USB plugs: data and extra power |
| USB SSD, 250 GB | a copy of the library | optional: for playing with no network. ext4, labelled `PICKUP` (see the README) |
| Power adapter, 12 V 3.33 A (40 W) | all power | |
| DC jack (female) with screw terminal | 12 V onto wires | + and − marked on the terminal |
| 2 lever connectors (Wago, 3 openings) | joins the wires | one for plus, one for minus |
| Fuse holder + fuse, 2.5 A slow | protects the Pi branch | any 2–3 A fuse works |
| Converter A: 12 → 5 V, 5 A, USB-C | powers the Pi, and through it the display | |
| Converter B: 12 → 5 V, 3 A, USB-A | powers the drive | sealed "12 V to USB" type with two bare input wires (8–35 V in) |
| 2 jumper wires, female–female | 5 V and ground to the display | |
| Audio cable, 3.5 mm | sound out | from the Pi's headphone jack to the amplifier |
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

No `DSI-1`: reseat the ribbon at both ends, check the two wires, and start the Pi again.
Stripes, or `edt_ft5x06 … Unable to fetch data` in `dmesg`, with anything other than
`throttled=0x0`: the power is too weak.

A picture upside down in its case is turned on the screen itself: Inställningar,
Konfiguration, Skärmens håll. The touches turn with it.

## Power

![Power wiring](power.svg)

One 12 V adapter feeds everything:

1. The adapter goes into the **DC jack** with screw terminal.
2. From the DC jack's **+** a red wire goes into the **plus Wago**; from its **−** a black wire
   goes into the **minus Wago**.
3. Out of the **plus Wago** come two red wires:
   - one through the **fuse** to **IN +** on **converter A** (the Pi's),
   - one straight to **IN +** on **converter B** (the drive's).
4. Out of the **minus Wago** come two black wires, to **IN −** on each converter.
5. Converter A's USB-C goes into the Pi's power input. The display takes its power from the Pi.
6. Converter B's USB-A takes the drive case's **second USB plug** (the one for power). The
   case's **first USB plug** (data) goes into one of the Pi's USB ports.

### Why it is wired this way

- **The drive needs a supply of its own.** Spinning up, it draws more than the Pi 4's USB
  ports give (1.2 A between all four, a limit in the hardware). On the Pi alone the ports cut out
  again and again (`over-current change` in `dmesg`).
- **The fuse is on the Pi's branch only.** The adapter limits its own current if something
  shorts, so a fuse is not strictly needed. Kept in front of the Pi it protects the most
  expensive part, and the drive's spin-up current does not pass through it.

### Power budget

Rough figures at 12 V:

| Load | Typical | Peak |
|---|---|---|
| Pi 4 with the display (through converter A) | 0.6 A | 1.1 A |
| CD drive (through converter B) | 0.3 A playing | about 1 A spinning up |
| **Total** | **about 1 A** | **about 2 A** |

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
screen's goes is `volume_cap` in the config.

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
| Nothing at all | fuse blown, or plus and minus swapped at the DC jack; measure 12 V at converter A's IN |
| Screen dark, the Pi runs | the ribbon, or the 5 V and ground wires |
| Picture, but no touch | the ribbon is not fully in |
| A pointer in the middle of the screen | install.sh was not run to its end (it writes the invisible cursor theme) |
| No sound | the radio is not on PU; or the volume on the screen; or a USB sound card was unplugged after the install (run install.sh again) |
| Sound from one side only, or thin | Mono-ljud is off |
| Hum | the audio cable runs along the 12 V wires; move it apart |
| The disk drops out, or the Pi restarts, when the CD spins up | the SSD and the drive together draw more than the Pi's USB ports give (1.2 A in all): give the SSD a powered hub, or its own 5 V |
| Synk says Ingen disk | the disk is not plugged in, or not labelled `PICKUP`; `lsblk -o NAME,LABEL` |
