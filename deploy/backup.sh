#!/usr/bin/env bash
set -euo pipefail
umask 077
destination="/var/backups/tripsplit/$(date -u +%Y%m%dT%H%M%S)"
install -d -m 0700 "$destination"
# Online backup correctly includes committed WAL transactions.
sqlite3 /var/lib/tripsplit/tripsplit.db ".backup '$destination/tripsplit.db'"
test "$(sqlite3 "$destination/tripsplit.db" 'PRAGMA integrity_check;')" = 'ok'
if [ -d /var/lib/tripsplit/keys ]; then cp -a /var/lib/tripsplit/keys "$destination/keys"; fi
printf 'Backup complete: %s\n' "$destination"
# Retention deliberately manual: no automatic deletion of user backups.
