#!/usr/bin/env bash
set -euo pipefail
umask 077
destination="/var/backups/tripsplit/$(date -u +%Y%m%dT%H%M%S)"
install -d -m 0700 "$destination"
# Hold the DB writer while backing up committed WAL data and immutable private files.
python3 - "$destination" <<'PY'
import pathlib, shutil, sqlite3, sys
root = pathlib.Path('/var/lib/tripsplit')
dest = pathlib.Path(sys.argv[1])
with sqlite3.connect(root / 'tripsplit.db', timeout=30) as gate:
    gate.execute('BEGIN IMMEDIATE')
    with sqlite3.connect(root / 'tripsplit.db') as source, sqlite3.connect(dest / 'tripsplit.db') as target:
        source.backup(target)
        if target.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
            raise RuntimeError('Backup integrity failed')
    for name in ('keys', 'private-wallet'):
        if (root / name).is_dir():
            shutil.copytree(root / name, dest / name)
    gate.rollback()
PY
printf 'Backup complete: %s\n' "$destination"
# Retention deliberately manual: no automatic deletion of user backups.
