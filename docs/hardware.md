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
| [Adafruit Mini Color TFT with Joystick FeatherWing](https://www.adafruit.com/product/3321) | screen and buttons | 160×80 ST7735R on SPI; a seesaw chip on I2C (`0x5E`) for the joystick, A/B, backlight and screen reset |
| USB sound card (C-Media) | sound out | 3.5 mm jack; the Pi's own jack is not used |
| Lepai LP-2020A+ | amplifier | TA2020, two channels, 12 V DC in |
| Two passive speakers | sound | 4–8 Ω, on the amplifier's speaker terminals |
| Laptop DVD drive in a USB–SATA case | CD | MATSHITA UJ8B0. The case has two USB plugs: data and extra power |
| Power adapter, 12 V 3.33 A (40 W) | all power | 12 V 5 A if the Pi restarts at high volume (see [Power](#power)) |
| DC Y-cable | splits the 12 V | one end to the amplifier, one to the DC jack |
| DC jack (female) with screw terminal | 12 V onto wires | + and − marked on the terminal |
| 2 lever connectors (Wago, 3 openings) | joins the wires | one for plus, one for minus |
| Fuse holder + fuse, 2.5 A slow | protects the Pi branch | any 2–3 A fuse, slow or fast, works |
| Converter A: 12 → 5 V, 5 A, USB-C | powers the Pi | |
| Converter B: 12 → 5 V, 3 A, USB-A | powers the drive | sealed "12 V to USB" type with two bare input wires (8–35 V in) |
| Jumper wires, female–female | screen to Pi | 8 of them |
| Red and black wire, about 0.75 mm² | 12 V wiring | red is always plus, black always minus |

## Power

![Power wiring](power.svg)

One 12 V adapter feeds everything:

1. The adapter goes into the **DC Y-cable**. One end goes to the **amplifier**'s 12 V input, the
   other to the **DC jack** with screw terminal.
2. From the DC jack's **+** a red wire goes into the **plus Wago**; from its **−** a black wire
   goes into the **minus Wago**.
3. Out of the **plus Wago** come two red wires:
   - one through the **fuse** to **IN +** on **converter A** (the Pi's),
   - one straight to **IN +** on **converter B** (the drive's).
4. Out of the **minus Wago** come two black wires, to **IN −** on each converter.
5. Converter A's USB-C goes into the Pi's power input.
6. Converter B's USB-A takes the drive case's **second USB plug** (the one for power). The
   case's **first USB plug** (data) goes into one of the Pi's USB ports.

### Why it is wired this way

- **The drive needs a supply of its own.** Spinning up, it draws more than the Pi 4's USB
  ports give (1.2 A between all four, a limit in the hardware). On the Pi alone the ports cut out
  again and again (`over-current change` in `dmesg`), and the sound card with them. Its second
  plug used to go into a USB phone charger; converter B replaces that, so one adapter is
  enough.
- **The fuse is on the Pi's branch only.** The adapter limits its own current if something
  shorts, so a fuse is not strictly needed. Kept in front of the Pi it protects the most
  expensive part, and the drive's spin-up current does not pass through it.

### Power budget

Rough figures at 12 V:

| Load | Typical | Peak |
|---|---|---|
| Pi 4 with sound card and screen (through converter A) | 0.4 A | 0.8 A |
| CD drive (through converter B) | 0.3 A playing | about 1 A spinning up |
| Amplifier at the player's volume cap (60) | 0.3–0.8 A | more on loud bass |
| **Total** | **about 1–2 A** | **about 2.5 A** |

The 3.33 A adapter covers it with the volume cap in `[player]`. If the Pi ever restarts on
loud music (`vcgencmd get_throttled` shows anything other than `throttled=0x0`), use a 12 V 5 A
adapter of the same plug size.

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

## Screen

![Screen wiring](screen.svg)

Eight female–female jumper wires from the FeatherWing to the Pi's 40-pin header:

| FeatherWing | Pi pin | Pi function |
|---|---|---|
| 3V | 1 | 3.3 V |
| GND | 9 (or any ground) | ground |
| SCK | 23 | GPIO11, SPI clock |
| MO | 19 | GPIO10, SPI data |
| 5 | 24 | GPIO8, screen chip select |
| 6 | 22 | GPIO25, screen data/command |
| SDA | 3 | GPIO2, I2C data |
| SCL | 5 | GPIO3, I2C clock |

- Pin 1 of the Pi's header is at the end away from the USB ports, on the row nearest the
  middle of the board. Odd pins are on that row, even pins on the row at the board's edge.
- On the FeatherWing, **5** and **6** are the first and second pins next to SCL on the short
  header ([Feather pinout](https://learn.adafruit.com/adafruit-feather/feather-specification)).
- MISO is not used. Nothing on the FeatherWing needs 5 V.
- Never connect the FeatherWing's 3V to a 5 V pin (2 or 4).

### Checking the screen

```sh
sudo raspi-config nonint do_spi 0
sudo raspi-config nonint do_i2c 0
i2cdetect -y 1          # 5e should be in the table: the seesaw (buttons, backlight)
python3 display/minitft.py
```

`minitft.py` draws colour bars, a white frame and the joystick's direction for a minute. No
`5e` in `i2cdetect` means SDA, SCL, 3V or GND is wrong; a lit but blank screen means SCK, MO,
5 or 6 is wrong.

The panel wants colour inversion off and RGB order (`MADCTL 0x60`), with the picture 24 rows into
the controller's memory, and runs at 4 MHz on SPI. These were found on the panel itself and
differ from Adafruit's library defaults.

## Sound

- The **USB sound card** goes into any of the Pi's USB ports.
- A **3.5 mm audio cable** goes from the sound card's output to the amplifier's line input
  (a 3.5 mm-to-RCA cable if you use the amplifier's RCA input).
- The **speakers** go on the amplifier's speaker terminals: left speaker on L, right on R,
  red/+ on + and black/− on −. Keep loose strands from touching between + and −.
- Turn the amplifier's own volume knob to a fixed middle position and leave it; the player sets
  the volume (A and B). Bass and treble on the amplifier: as you like it.

Check: `speaker-test -c 2 -t wav` says "Front Left" and "Front Right" from each speaker in
turn. Swap the speaker wires on the amplifier if the sides are wrong.

The sound card's own control stays at 100 %; the player's softvol control "Pioneer" in
`/etc/asound.conf` does the volume, and 28 on the screen (−15 dB) is a good listening level
through this amplifier.

## CD drive

- **Data plug** → a USB port on the Pi.
- **Power plug** (the case's second USB plug) → converter B's USB-A.
- It shows up as `/dev/sr0`. `dmesg` should show the drive once and no `over-current change`
  lines.

## The Pi's ports, all together

| Port | What goes in |
|---|---|
| USB-C (power) | converter A |
| USB port | sound card |
| USB port | CD drive, data plug |
| GPIO header | the FeatherWing, 8 wires |
| Wi-Fi, Bluetooth (built in) | networks; a phone's sound and hotspot |

The HDMI ports and the Pi's own audio jack are not used.

## Troubleshooting

| What you see | Likely cause |
|---|---|
| Sound and drive drop out when a disc spins up | the drive's power plug is in the Pi, not converter B |
| Pi restarts on loud music | adapter too weak: 12 V 5 A |
| Nothing at all | fuse blown, or plus and minus swapped at the DC jack; measure 12 V at converter A's IN |
| Screen lit but blank | SPI wires (SCK, MO, 5, 6) |
| Buttons and backlight dead | I2C wires (SDA, SCL) or 3V/GND |
| Hum from the speakers | the sound card's cable runs along the 12 V wires; move it apart |
