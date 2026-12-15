#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x .local-venv/bin/mlx_whisper ]; then
  uv venv --python 3.11 --allow-existing .local-venv
  uv pip install --python .local-venv/bin/python -r requirements.txt
fi
exec .local-venv/bin/python server.py
