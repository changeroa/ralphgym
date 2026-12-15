#!/bin/sh
set -eu
cd "$(dirname "$0")"
app="$PWD/G2 Polar.app"
mkdir -p "$app/Contents/MacOS"
cp Info.plist "$app/Contents/"
swiftc main.swift HeartRate.swift -o "$app/Contents/MacOS/G2Polar"
codesign --force -s - "$app"
open -g "$app"
