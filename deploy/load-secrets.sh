#!/usr/bin/env bash
set -euo pipefail
# Opt-in: fetch NAME=value lines from Secret Manager. Never source/eval or print them.
test "$(id -u)" = 0 || { echo 'Run with sudo.' >&2; exit 1; }
: "${PROJECT_ID:?Set PROJECT_ID}"
SECRET_ID="${SECRET_ID:-tripsplit-runtime}"
umask 077
temporary="$(mktemp /etc/tripsplit.env.XXXXXX)"
trap 'rm -f -- "$temporary"' EXIT
gcloud secrets versions access latest --project "$PROJECT_ID" --secret "$SECRET_ID" --out-file "$temporary"
python3 - "$temporary" <<'PY'
import pathlib,re,sys
data=pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
allowed={'Ai__ApiKey','Ai__Model','GoogleMaps__EnablePaidApi','GoogleMaps__BrowserApiKey','GoogleMaps__ServerApiKey','Mqtt__Enabled','Mqtt__Host','Mqtt__Port','Mqtt__Username','Mqtt__Password','Mqtt__UseTls'}
for line in data.splitlines():
    if not line.strip() or line.lstrip().startswith('#'): continue
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*=.*',line) or line.split('=',1)[0] not in allowed:
        raise SystemExit('Unsupported environment variable in secret; existing configuration retained.')
PY
chmod 0600 "$temporary"
chown root:root "$temporary"
mv -f -- "$temporary" /etc/tripsplit.env
systemctl restart tripsplit
printf 'Runtime secret loaded without printing values. Verify health and provider UI.\n'
