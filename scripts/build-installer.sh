#!/usr/bin/env bash
# Builds dist/ClearTube-Portable-<v>.exe (electron-builder) and
# dist/ClearTube-Setup-<v>.exe (native makensis, no Wine needed).
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
npx electron-builder --win portable
makensis -V2 -DVERSION="$VERSION" build/installer.nsi
ls -la dist/*.exe
