#!/usr/bin/env bash
# ==============================================================================
# HUGO SMART HOME AI — Factory-Clean Hugo Server Installer
# Supports: Linux (ARM64 / x86-64 with systemd) and Android (Termux with runit)
# Zero legacy home IPs, MACs, coordinates, tokens, or credentials.
# ==============================================================================
set -euo pipefail

APP_ROOT="${HUGO_BOX_HOME:-$HOME/hugo-smart-home-ai}"
DATA_DIR="$APP_ROOT/data"
LOG_DIR="$APP_ROOT/logs"
CFG_DIR="$APP_ROOT/configs"
BACKUP_DIR="$APP_ROOT/backups"
VENV_DIR="$APP_ROOT/.venv"
SRC_DIR="${HUGO_SRC_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"

echo "[HUGO-BOX] Initializing factory-clean layout at $APP_ROOT"
mkdir -p "$APP_ROOT" "$DATA_DIR" "$LOG_DIR" "$CFG_DIR" "$BACKUP_DIR"
chmod 700 "$CFG_DIR" "$BACKUP_DIR"

# 1. Hardware & OS preflight
ARCH="$(uname -m)"
OS_NAME="$(uname -s)"
IS_TERMUX=0
if [ -n "${PREFIX:-}" ] && [[ "$PREFIX" == *"com.termux"* ]]; then
  IS_TERMUX=1
fi
echo "[HUGO-BOX] Detected OS=$OS_NAME ARCH=$ARCH TERMUX=$IS_TERMUX"

# 2. Copy application source cleanly (edge, drivers, modules, ai)
rm -rf "$APP_ROOT/edge" "$APP_ROOT/drivers" "$APP_ROOT/modules" "$APP_ROOT/ai"
cp -R "$SRC_DIR/edge" "$APP_ROOT/edge"
cp -R "$SRC_DIR/drivers" "$APP_ROOT/drivers"
cp -R "$SRC_DIR/modules" "$APP_ROOT/modules"
cp -R "$SRC_DIR/ai" "$APP_ROOT/ai"

# 3. Python virtual environment
if [ ! -d "$VENV_DIR" ]; then
  python3 -m venv "$VENV_DIR"
fi
"$VENV_DIR/bin/pip" install --quiet --upgrade pip
"$VENV_DIR/bin/pip" install --quiet -r "$APP_ROOT/edge/requirements.txt"

# 4. Generate factory-clean .env if absent (SHADOW_MODE=true by default)
if [ ! -f "$CFG_DIR/edge.env" ]; then
  cat > "$CFG_DIR/edge.env" <<EOF
APP_ENV=production
EDGE_HOST=127.0.0.1
EDGE_PORT=8090
EDGE_DB_PATH=$DATA_DIR/hugo_edge.db
SHADOW_MODE=true
BOX_SERIAL=
BOX_CLOUD_TOKEN=
CLOUD_API_BASE_URL=https://hugo-smart-api.hugo-smart-api.workers.dev
GO2RTC_API_URL=http://127.0.0.1:1984
EOF
  chmod 600 "$CFG_DIR/edge.env"
fi

# 5. Initialize SQLite WAL database & verify integrity
PYTHONPATH="$APP_ROOT/edge:$APP_ROOT/drivers:$APP_ROOT/modules:$APP_ROOT/ai" \
  "$VENV_DIR/bin/python" -c "
from pathlib import Path
from hugo_server.db import EdgeDatabase
db = EdgeDatabase(Path('$DATA_DIR/hugo_edge.db'))
assert db.integrity_ok(), 'SQLite integrity check failed'
print('[HUGO-BOX] Factory SQLite DB initialized & verified OK')
"

# 6. Create run script (used by runit on Termux or systemd on Linux)
SHEBANG="#!/usr/bin/env bash"
if [ "$IS_TERMUX" -eq 1 ]; then
  SHEBANG="#!$PREFIX/bin/bash"
fi
cat > "$APP_ROOT/run-hugo-server.sh" <<EOF
$SHEBANG
set -euo pipefail
APP_ROOT="\${HUGO_BOX_HOME:-\$HOME/hugo-smart-home-ai}"
cd "\$APP_ROOT"
set -a
[ -f "\$APP_ROOT/configs/edge.env" ] && . "\$APP_ROOT/configs/edge.env"
set +a
export PYTHONPATH="\$APP_ROOT/edge:\$APP_ROOT/drivers:\$APP_ROOT/modules:\$APP_ROOT/ai"
exec "\$APP_ROOT/.venv/bin/uvicorn" hugo_server.main:app --host "\${EDGE_HOST:-127.0.0.1}" --port "\${EDGE_PORT:-8090}"
EOF
chmod +x "$APP_ROOT/run-hugo-server.sh"

if [ "$IS_TERMUX" -eq 1 ] && [ -d "$PREFIX/var/service" ]; then
  SVC_DIR="$PREFIX/var/service/hugo-smart-edge"
  mkdir -p "$SVC_DIR/log"
  cat > "$SVC_DIR/run" <<EOF
#!/data/data/com.termux/files/usr/bin/sh
exec 2>&1
exec "$APP_ROOT/run-hugo-server.sh"
EOF
  chmod +x "$SVC_DIR/run"
  echo "[HUGO-BOX] Registered Termux runit service: hugo-smart-edge"
fi

echo "[HUGO-BOX] Installation complete (Factory Clean, SHADOW_MODE=true)."
