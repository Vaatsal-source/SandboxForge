#!/usr/bin/env bash
# Pull the latest code, rebuild, and restart. Run on the server:  sudo bash /opt/sandboxforge/deploy/update.sh
set -euo pipefail
APP_DIR="${APP_DIR:-/opt/sandboxforge}"
APP_USER="sandboxforge"
[ "$(id -u)" -eq 0 ] || { echo "Run this with sudo."; exit 1; }
URL="$(cat "$APP_DIR/.deployed-url")"

sudo -u "$APP_USER" git -C "$APP_DIR" pull --ff-only

REQ="$APP_DIR/backend/requirements.txt"
if [ "$(head -c2 "$REQ" | od -An -tx1 | tr -d ' \n')" = "fffe" ]; then
  iconv -f UTF-16 -t UTF-8 "$REQ" | tr -d '\r' > /tmp/requirements.utf8.txt
else
  tr -d '\r' < "$REQ" > /tmp/requirements.utf8.txt
fi
chmod 644 /tmp/requirements.utf8.txt
sudo -u "$APP_USER" "$APP_DIR/backend/.venv/bin/pip" install -r /tmp/requirements.utf8.txt
sudo -u "$APP_USER" bash -c "cd '$APP_DIR/frontend' && npm ci && NEXT_PUBLIC_API_URL='$URL' npm run build"

systemctl restart sandboxforge-backend sandboxforge-frontend
echo "Updated. $URL"
