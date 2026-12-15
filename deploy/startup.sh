#!/usr/bin/env bash
set -euo pipefail
# Ubuntu 24.04; self-contained .NET linux-x64 release, no SDK needed on VM.
# Safe to rerun: application data and secrets are never replaced.
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y nginx curl ca-certificates sqlite3 libicu74 libssl3t64 python3
id tripsplit >/dev/null 2>&1 || useradd --system --home /var/lib/tripsplit --shell /usr/sbin/nologin tripsplit
install -d -m 0755 /opt/tripsplit/releases
install -d -o tripsplit -g tripsplit -m 0700 /var/lib/tripsplit
install -d -m 0700 /var/backups/tripsplit
if [ ! -f /etc/tripsplit.env ]; then
    install -m 0600 /dev/null /etc/tripsplit.env
    printf '%s\n' '# Optional: Ai__ApiKey=your-Gemini-key' '# Ai__Model=your-supported-model-id' >> /etc/tripsplit.env
fi
release_dir="/opt/tripsplit/releases/$(date -u +%Y%m%dT%H%M%S)-$$"
install -d -m 0755 "$release_dir"
archive="$(mktemp --suffix=.tar.gz)"
if [ -n "${TRIPSPLIT_ARCHIVE:-}" ]; then
    cp -- "$TRIPSPLIT_ARCHIVE" "$archive"
else
    curl --fail --location --retry 5 'https://github.com/dinhtien58/tripsplit-cloud/releases/latest/download/tripsplit-linux-x64.tar.gz' -o "$archive"
fi
tar -xzf "$archive" -C "$release_dir"
test -f "$release_dir/TripSplit.Web"
test -f "$release_dir/deploy/tripsplit.service"
chmod 0755 "$release_dir/TripSplit.Web"
# Release contains app and reviewed infrastructure configuration, never DB or secrets.
install -m 0644 "$release_dir/deploy/tripsplit.service" /etc/systemd/system/tripsplit.service
install -m 0644 "$release_dir/deploy/nginx.conf" /etc/nginx/sites-available/tripsplit
ln -sfn /etc/nginx/sites-available/tripsplit /etc/nginx/sites-enabled/default
ln -sfn "$release_dir" /opt/tripsplit/current
install -m 0750 "$release_dir/deploy/backup.sh" /usr/local/sbin/tripsplit-backup
install -m 0644 "$release_dir/deploy/tripsplit-backup.service" /etc/systemd/system/tripsplit-backup.service
install -m 0644 "$release_dir/deploy/tripsplit-backup.timer" /etc/systemd/system/tripsplit-backup.timer
systemctl daemon-reload
systemctl enable tripsplit nginx tripsplit-backup.timer
systemctl restart tripsplit
nginx -t
systemctl restart nginx
systemctl start tripsplit-backup.timer
for attempt in $(seq 1 30); do
    if curl --fail --silent http://127.0.0.1:5000/health; then
        printf '\nTripSplit deployment healthy.\n'
        exit 0
    fi
    sleep 2
done
systemctl status tripsplit --no-pager
exit 1
