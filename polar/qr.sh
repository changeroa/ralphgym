#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
umask 077
mkdir -p polar-private
ip=$(ipconfig getifaddr en0)
key=$(cat "$HOME/Library/Caches/local.g2workout.polar/key")
version=${1:-12}
case "$version" in 11|12) ;; *) exit 1 ;; esac
file="polar-private/G2-Polar-v$version-QR.png"
printf 'http://%s:5173/?v=%s&polar=%s' "$ip" "$version" "$key" | qrencode -s 12 -m 4 -o "$file"
if [ "${2:-}" != "--save-only" ]; then open "$file"; fi
