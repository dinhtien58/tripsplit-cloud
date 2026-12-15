#!/usr/bin/env bash
set -euo pipefail
# Opt-in setup on an Ubuntu VM. Broker is deliberately loopback-only.
test "$(id -u)" = 0 || { echo 'Run with sudo.' >&2; exit 1; }
apt-get update
apt-get install -y mosquitto mosquitto-clients
install -d -m 0755 /etc/mosquitto/conf.d
if [ -f /etc/mosquitto/tripsplit-passwords ]; then
    mosquitto_passwd /etc/mosquitto/tripsplit-passwords tripsplit-app
else
    mosquitto_passwd -c /etc/mosquitto/tripsplit-passwords tripsplit-app
fi
printf '%s\n' 'user tripsplit-app' 'topic readwrite tripsplit/trips/+/events' > /etc/mosquitto/tripsplit-acl
chown root:mosquitto /etc/mosquitto/tripsplit-passwords /etc/mosquitto/tripsplit-acl
chmod 0640 /etc/mosquitto/tripsplit-passwords /etc/mosquitto/tripsplit-acl
cat > /etc/mosquitto/conf.d/tripsplit.conf <<'CONF'
listener 1883 127.0.0.1
allow_anonymous false
password_file /etc/mosquitto/tripsplit-passwords
acl_file /etc/mosquitto/tripsplit-acl
CONF
systemctl enable mosquitto
systemctl restart mosquitto
printf 'Broker configured on 127.0.0.1:1883. Set Mqtt__Username/Password in /etc/tripsplit.env and restart tripsplit.\n'
