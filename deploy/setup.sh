#!/usr/bin/env bash
# One-time server setup for Sandbox Forge on a fresh Ubuntu 24.04 EC2 instance.
# Run as root from a clone of the repo at /opt/sandboxforge, after creating backend/.env:
#     sudo bash /opt/sandboxforge/deploy/setup.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/sandboxforge}"
APP_USER="sandboxforge"

[ "$(id -u)" -eq 0 ] || { echo "Run this with sudo."; exit 1; }
[ -d "$APP_DIR/backend" ] || { echo "Expected the repo at $APP_DIR. Clone it there first."; exit 1; }
[ -f "$APP_DIR/backend/.env" ] || { echo "Missing $APP_DIR/backend/.env. Create it first (see docs/DEPLOY.md)."; exit 1; }

echo "==> Public hostname"
if [ -z "${DOMAIN:-}" ]; then
  IP="$(curl -fsS https://checkip.amazonaws.com | tr -d '[:space:]')"
  DOMAIN="${IP//./-}.sslip.io"   # sslip.io resolves a1-b2-c3-d4.sslip.io to the IP, so no domain purchase is needed
fi
echo "    $DOMAIN"

echo "==> Access login for the live workspace (HTTP basic auth on /app, /api and /ws)"
echo "    The landing page, sign-up page and the recorded /demo stay public either way."
echo "    Leave the username blank to run WITHOUT a password. Anyone who finds the address can then"
echo "    run code on this server and use your Gemini keys."
if [ -z "${DEPLOY_USER+x}" ]; then read -rp "    Username (blank = no password): " DEPLOY_USER; fi
if [ -n "$DEPLOY_USER" ] && [ -z "${DEPLOY_PASS:-}" ]; then read -rsp "    Password: " DEPLOY_PASS; echo; fi
if [ -n "$DEPLOY_USER" ] && [ -z "$DEPLOY_PASS" ]; then echo "A username needs a password."; exit 1; fi

echo "==> System packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl gnupg git docker.io software-properties-common debian-keyring debian-archive-keyring apt-transport-https
systemctl enable --now docker

echo "==> Swap (a 2 GB instance can run out of memory during the Next.js build)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Python 3.11 (the project pins 3.11; Ubuntu 24.04 ships 3.12)"
add-apt-repository -y ppa:deadsnakes/ppa
apt-get update -y
apt-get install -y python3.11 python3.11-venv

echo "==> Node.js 22 (Next.js 16 needs Node 20.9+; this runs NodeSource's official setup script)"
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

echo "==> Caddy (HTTPS reverse proxy)"
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y
apt-get install -y caddy

echo "==> Service user"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /bin/bash "$APP_USER"
usermod -aG docker "$APP_USER"   # note: docker group membership is effectively root on this machine
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
chmod 600 "$APP_DIR/backend/.env"

echo "==> Backend dependencies"
# requirements.txt is saved as UTF-16 on Windows; convert to UTF-8 for pip if needed
REQ="$APP_DIR/backend/requirements.txt"
if [ "$(head -c2 "$REQ" | od -An -tx1 | tr -d ' \n')" = "fffe" ]; then
  iconv -f UTF-16 -t UTF-8 "$REQ" | tr -d '\r' > /tmp/requirements.utf8.txt
else
  tr -d '\r' < "$REQ" > /tmp/requirements.utf8.txt
fi
chmod 644 /tmp/requirements.utf8.txt
sudo -u "$APP_USER" bash -c "cd '$APP_DIR/backend' && python3.11 -m venv .venv && .venv/bin/pip install --upgrade pip && .venv/bin/pip install -r /tmp/requirements.utf8.txt"
mkdir -p "$APP_DIR/backend/agent_workspace" && chown "$APP_USER:$APP_USER" "$APP_DIR/backend/agent_workspace"

echo "==> Pre-pulling the sandbox image so the first run is not slow"
docker pull python:3.11-slim

echo "==> Frontend build (API URL is baked in at build time)"
sudo -u "$APP_USER" bash -c "cd '$APP_DIR/frontend' && npm ci && NEXT_PUBLIC_API_URL='https://$DOMAIN' npm run build"
echo "https://$DOMAIN" > "$APP_DIR/.deployed-url"

echo "==> systemd services"
for unit in sandboxforge-backend sandboxforge-frontend; do
  sed -e "s#__APP_DIR__#$APP_DIR#g" -e "s#__APP_USER__#$APP_USER#g" "$APP_DIR/deploy/$unit.service" > "/etc/systemd/system/$unit.service"
done
systemctl daemon-reload
systemctl enable --now sandboxforge-backend sandboxforge-frontend

echo "==> Caddy config"
AUTH_BLOCK=""
if [ -n "$DEPLOY_USER" ]; then
  HASH="$(caddy hash-password --plaintext "$DEPLOY_PASS")"
  AUTH_BLOCK="    # Only the live workspace needs the login: the page, the API and the WebSocket
    @live path /app /app/* /api/* /ws/*
    basic_auth @live {
        $DEPLOY_USER $HASH
    }
"
fi
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
    encode gzip

${AUTH_BLOCK}
    # API and WebSocket go to FastAPI, everything else to Next.js
    @backend path /api/* /ws/*
    handle @backend {
        reverse_proxy 127.0.0.1:8001
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
CADDY
systemctl restart caddy

echo
echo "Done. Open:  https://$DOMAIN"
echo "(The first request can take a few seconds while Caddy gets its certificate.)"
echo "Logs:  journalctl -u sandboxforge-backend -f    |    journalctl -u sandboxforge-frontend -f"
