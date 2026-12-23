#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST="${DEPLOY_HOST:-luma-tencent}"
REMOTE_DIR="${DEPLOY_DIR:-/opt/luma}"
BACKUP_DIR="${DEPLOY_BACKUP_DIR:-/opt/luma-backups}"
SERVICE="${DEPLOY_SERVICE:-luma}"
URL="${DEPLOY_URL:-https://43.128.94.70.sslip.io}"
STAMP="$(date +%Y%m%d-%H%M%S)"
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=15)

cd "$ROOT"

echo "[deploy] building app..."
npm run build

echo "[deploy] backing up production code and database..."
ssh "${SSH_OPTS[@]}" "$HOST" bash -s -- \
  "$REMOTE_DIR" "$BACKUP_DIR" "$STAMP" <<'REMOTE'
set -euo pipefail
REMOTE_DIR="$1"
BACKUP_DIR="$2"
STAMP="$3"

mkdir -p "$BACKUP_DIR" 2>/dev/null || {
  sudo -n mkdir -p "$BACKUP_DIR"
  sudo -n chown "$(id -un):$(id -gn)" "$BACKUP_DIR"
}

tar -czf "$BACKUP_DIR/pre-deploy-code-$STAMP.tar.gz" \
  -C "$REMOTE_DIR" \
  --exclude=node_modules --exclude=data --exclude=.env --exclude=.env.bak-https \
  dist server public scripts package.json package-lock.json index.html \
  vite.config.js README.md .env.example

python3 - "$REMOTE_DIR/data/luma.sqlite" "$BACKUP_DIR/luma-$STAMP.sqlite" <<'PY'
import sqlite3
import sys

src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close()
src.close()
PY

echo "[deploy] backup: $BACKUP_DIR/pre-deploy-code-$STAMP.tar.gz"
echo "[deploy] backup: $BACKUP_DIR/luma-$STAMP.sqlite"
REMOTE

echo "[deploy] syncing files..."
rsync -rlptz --checksum \
  -e "ssh ${SSH_OPTS[*]}" \
  --exclude='/.git/' \
  --exclude='/node_modules/' \
  --exclude='/data/' \
  --exclude='/.env' \
  --exclude='/.env.bak-*' \
  --exclude='/luma.sqlite*' \
  --exclude='/tests/' \
  --exclude='/qa/' \
  --exclude='/playwright-report/' \
  --exclude='/test-results/' \
  --exclude='.DS_Store' \
  --exclude='*.log' \
  ./ "$HOST:$REMOTE_DIR/"

echo "[deploy] restarting service..."
ssh "${SSH_OPTS[@]}" "$HOST" bash -s -- "$SERVICE" <<'REMOTE'
set -euo pipefail
SERVICE="$1"
sudo -n systemctl restart "$SERVICE"
sleep 2
systemctl is-active --quiet "$SERVICE"
REMOTE

echo "[deploy] verifying production..."
code=""
for _ in 1 2 3 4 5; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$URL/api/me" || true)"
  if [ "$code" = "401" ] || [ "$code" = "200" ]; then
    break
  fi
  sleep 2
done

if [ "$code" != "401" ] && [ "$code" != "200" ]; then
  echo "[deploy] health check failed: HTTP $code" >&2
  exit 1
fi

echo "[deploy] live: $URL"
