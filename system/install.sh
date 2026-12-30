#!/bin/sh
# Installs Pioneer Pickup on Raspberry Pi OS Lite. Run from the checkout:
#   sudo system/install.sh
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)

apt-get update
apt-get install -y mpv cage chromium curl grim \
    bluez-alsa-utils bluez-tools python3-dbus python3-libdiscid cdparanoia ffmpeg

# The touch screen: the player may set its light, and a browser shows the player's page on it.
install -m 644 "$REPO/system/pioneer-cd-backlight.rules" /etc/udev/rules.d/50-pioneer-cd-backlight.rules
udevadm control --reload
udevadm trigger --subsystem-match=backlight --action=add
# No pointer in the middle of the picture, and none of Chromium's own bubbles
# (translate, passwords, notifications), as on Pioneer TV.
# The compositor looks its pointer up by theme name in XCURSOR_PATH (set in
# pioneer-cd-screen.service to this folder alone): the invisible theme is
# there under the name asked for and as "default", which is what is used
# when no name is.
for theme in pioneer-pickup-blank default; do
    python3 "$REPO/system/blank-cursors.py" "/usr/share/pioneer-pickup/icons/$theme"
done
install -D -m 644 "$REPO/system/chromium-policies.json" /etc/chromium/policies/managed/pioneer-pickup.json
install -m 644 "$REPO/system/pioneer-cd-screen.service" /etc/systemd/system/pioneer-cd-screen.service

# The USB sound card is the default output, through the player's own volume
# control (see the file). An older /etc/asound.conf is kept beside it.
# The card: a USB sound card if there is one, else the Pi's own headphone jack.
CARD=${SOUND_CARD:-$([ -e /proc/asound/Device ] && echo Device || echo Headphones)}
[ "$CARD" = Headphones ] && OUT="plughw:CARD=$CARD,DEV=0" || OUT="dmix:CARD=$CARD,DEV=0"
sed -e "s|@CARD@|$CARD|g" -e "s|@OUT@|$OUT|g" "$REPO/system/asound.conf" > /tmp/pioneer-cd-asound.conf
if ! cmp -s /tmp/pioneer-cd-asound.conf /etc/asound.conf; then
    [ -s /etc/asound.conf ] && cp /etc/asound.conf "/etc/asound.conf.bak-$(date +%F)"
    install -m 644 /tmp/pioneer-cd-asound.conf /etc/asound.conf
fi
rm -f /tmp/pioneer-cd-asound.conf
echo "Sound goes out through the card $CARD."

# Bluetooth (Blåtand on the screen): a speaker called Pioneer CD. BlueALSA
# only receives and plays to the default output; bt-agent accepts pairing
# without a code, which the player allows only while Blåtand is open.
rfkill unblock bluetooth
sed -i -e 's/^#\?Name = .*/Name = Pioneer CD/' -e 's/^#\?Class = .*/Class = 0x200414/' \
    -e 's/^#\?DiscoverableTimeout = .*/DiscoverableTimeout = 0/' /etc/bluetooth/main.conf
install -D -m 644 "$REPO/system/bluealsa-sink.conf" /etc/systemd/system/bluealsa.service.d/pioneer-cd.conf
# A phone's sound follows the player's choice of stereo or mono.
install -D -m 644 "$REPO/system/bluealsa-aplay.conf" /etc/systemd/system/bluealsa-aplay.service.d/pioneer-cd.conf
install -m 644 "$REPO/system/pioneer-cd-sound.rules" /etc/polkit-1/rules.d/50-pioneer-cd-sound.rules
# Updating and restarting from the screen (Inställningar, System).
install -m 644 "$REPO/system/pioneer-cd-system.rules" /etc/polkit-1/rules.d/50-pioneer-cd-system.rules
sed "s|@REPO@|$REPO|" "$REPO/system/pioneer-cd-update.service" > /etc/systemd/system/pioneer-cd-update.service
install -m 644 "$REPO/system/pioneer-cd-bt-agent.service" /etc/systemd/system/pioneer-cd-bt-agent.service
# With no Wi-Fi, the player may bring up a paired phone's internet over Bluetooth.
install -m 644 "$REPO/system/pioneer-cd-network.rules" /etc/polkit-1/rules.d/50-pioneer-cd-network.rules

# Spara skivan sends saved CDs to the server with a key of its own (see [upload]).
install -d -o pi -g pi /var/lib/pioneer-cd
install -d -m 700 -o pi -g pi /var/lib/pioneer-cd/ssh
[ -f /var/lib/pioneer-cd/ssh/id_ed25519 ] || \
    sudo -u pi ssh-keygen -q -t ed25519 -N "" -C "pioneer-cd upload" -f /var/lib/pioneer-cd/ssh/id_ed25519

# The library's own disk, for where there is no network (player/pioneercd/disk.py): a
# USB disk with an ext4 file system labelled PICKUP is mounted at /mnt/pickup when it
# is there (nofail: the Pi starts without it), and the player has a folder on it.
#   To make one: sudo mkfs.ext4 -L PICKUP /dev/sdX1   (everything on it is lost)
mkdir -p /mnt/pickup
if ! grep -q "LABEL=PICKUP" /etc/fstab; then
    cp /etc/fstab "/etc/fstab.bak-$(date +%F)"
    echo "LABEL=PICKUP /mnt/pickup ext4 noatime,nofail,x-systemd.automount,x-systemd.device-timeout=5s 0 2" >> /etc/fstab
    systemctl daemon-reload
    systemctl start mnt-pickup.automount || true
fi
[ -e /dev/disk/by-label/PICKUP ] && install -d -o pi -g pi /mnt/pickup/pioneer-pickup || true

install -d -m 755 /etc/pioneer-cd
if [ ! -s /etc/pioneer-cd/config.toml ]; then
    install -m 640 -g pi "$REPO/player/config.example.toml" /etc/pioneer-cd/config.toml
fi

sed "s|@REPO@|$REPO|" "$REPO/system/pioneer-cd.service" > /etc/systemd/system/pioneer-cd.service
# A power cut right after an install once left every new file empty: write them out now.
sync
systemctl daemon-reload
systemctl enable bluealsa bluealsa-aplay pioneer-cd-bt-agent pioneer-cd pioneer-cd-screen
systemctl restart bluetooth bluealsa bluealsa-aplay pioneer-cd-bt-agent pioneer-cd pioneer-cd-screen
echo "Pioneer Pickup runs. Logs: journalctl -u pioneer-cd -f"
