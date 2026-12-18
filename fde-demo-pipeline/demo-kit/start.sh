#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-8765}"

if ! command -v python3 >/dev/null 2>&1; then
  echo "未找到 python3。macOS/Linux 请先安装 Python 3.9+，Windows 可直接运行：python serve.py"
  exit 1
fi

exec python3 serve.py --port "$PORT"
