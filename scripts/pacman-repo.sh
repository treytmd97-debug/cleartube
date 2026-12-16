#!/usr/bin/env bash
# Builds the pacman package source that Arch machines read for ClearTube updates.
# Usage: scripts/pacman-repo.sh <cleartube-X-x86_64.pacman> <output-dir>
# The output dir ends up with the package plus cleartube.db / cleartube.files, as real files
# (GitHub release assets can't be symlinks).
set -euo pipefail
pkg=$1
out=$2
mkdir -p "$out"
cp "$pkg" "$out/"
cd "$out"
rm -f cleartube.db* cleartube.files*
repo-add -q cleartube.db.tar.gz "$(basename "$pkg")"
for f in cleartube.db cleartube.files; do
  cp --remove-destination "$f.tar.gz" "$f"
done
ls -l
