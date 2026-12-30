#!/bin/sh
# Pioneer Pickup's update, started from the screen (Inställningar, System) as
# pioneer-cd-update.service, as root: what is new on GitHub is fetched into
# the checkout the player runs from, and installed, which restarts the player
# and the screen. How it went is left in /var/lib/pioneer-cd/last-update.json
# for the screen to tell. From Pioneer TV, which updates itself the same way.
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
STATE=/var/lib/pioneer-cd
cd "$REPO"
# The checkout belongs to the user who cloned it, and git refuses a repository owned by another.
OWNER=$(stat -c %U "$REPO")
git() { if [ "$OWNER" != root ]; then runuser -u "$OWNER" -- git "$@"; else command git "$@"; fi; }

FROM=$(git rev-parse --short HEAD)
finish() {
    printf '{"status":"%s","message":"%s","from":"%s","to":"%s","time":%d}\n' \
        "$1" "$2" "$FROM" "$(git rev-parse --short HEAD 2>/dev/null || echo '?')" "$(date +%s)" > "$STATE/last-update.json"
    chown "$OWNER" "$STATE/last-update.json" 2>/dev/null || true
}
trap 'finish failed "Uppdateringen misslyckades"' EXIT

BRANCH=$(git rev-parse --abbrev-ref HEAD)
git fetch --quiet origin "$BRANCH"
if [ "$FROM" = "$(git rev-parse --short "origin/$BRANCH")" ]; then
    trap - EXIT
    finish ok "Redan senaste versionen"
    exit 0
fi
git merge --ff-only --quiet "origin/$BRANCH"
sync
DEBIAN_FRONTEND=noninteractive "$REPO/system/install.sh"
trap - EXIT
finish ok "Uppdaterad"
