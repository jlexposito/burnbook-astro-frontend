#!/usr/bin/env bash
# FOR CLAUDE (AI assistant) — not part of the site. See README.md here.
#
# usage: compare.sh <beforeDir> <afterDir> [diffDir]
#   For each screenshot in both dirs prints the number of differing pixels
#   (3% colour fuzz) and the bounding box of the change; writes highlighted
#   diff images to diffDir (default: <afterDir>/../diff). Size changes are
#   reported, not diffed.
set -u
B=${1:?before dir}; A=${2:?after dir}; D=${3:-$(dirname "$A")/diff}
HERE="$(cd "$(dirname "$0")" && pwd)"
ENGINE=$(command -v podman || command -v docker)
# Podman + SELinux enforcing: lets the container read the mounted folders
SEC=(); case "$ENGINE" in *podman) SEC=(--security-opt label=disable);; esac
mkdir -p "$D"
B=$(cd "$B" && pwd); A=$(cd "$A" && pwd); D=$(cd "$D" && pwd)
$ENGINE run --rm "${SEC[@]}" -v "$B:/b:ro" -v "$A:/a:ro" -v "$D:/d" shot:chromium sh -c '
for f in /b/*.png; do n=$(basename "$f"); [ -f "/a/$n" ] || { echo "$n: missing in after"; continue; }
  sb=$(magick identify -format "%wx%h" "$f" 2>/dev/null || identify -format "%wx%h" "$f")
  sa=$(magick identify -format "%wx%h" "/a/$n" 2>/dev/null || identify -format "%wx%h" "/a/$n")
  if [ "$sb" != "$sa" ]; then echo "$n: size $sb -> $sa"; continue; fi
  px=$(compare -metric AE -fuzz 3% "$f" "/a/$n" "/d/$n" 2>&1 >/dev/null | cut -d" " -f1)
  if [ "$px" = "0" ]; then echo "$n: same"; rm -f "/d/$n"; else
    # "%@" measures the changed area itself: trimming first would lose its offset (+0+0)
    box=$(compare -fuzz 3% "$f" "/a/$n" -compose src - 2>/dev/null | convert - -format "%@" info: 2>/dev/null)
    echo "$n: $px px differ, box $box"; fi
done'
