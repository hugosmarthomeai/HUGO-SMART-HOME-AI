#!/usr/bin/env bash
# Safe uninstaller for HUGO SMART HOME AI on Hugo Box
set -euo pipefail

APP_ROOT="${HUGO_BOX_HOME:-$HOME/hugo-smart-home-ai}"
if [ -n "${PREFIX:-}" ] && [ -d "$PREFIX/var/service/hugo-smart-edge" ]; then
  sv down "$PREFIX/var/service/hugo-smart-edge" 2>/dev/null || true
  rm -rf "$PREFIX/var/service/hugo-smart-edge"
fi
echo "[HUGO-BOX] Service stopped. Data preserved at $APP_ROOT/data (remove manually if factory wipe desired)."
