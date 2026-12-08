#!/usr/bin/env bash
# FOR CLAUDE (AI assistant) — not part of the site. See README.md here.
#
# usage: snap.sh <name> [outRoot]
#   Production-builds the current astro/ code, serves it like Cloudflare Pages
#   (serve.mjs, with public/_headers), and screenshots every page × viewport
#   into <outRoot>/shots-<name>, listing console errors and CSP violations.
#   outRoot defaults to $SNAP_OUT, else /tmp/burnbook-snap (use the scratchpad).
#   Env: ONLY=<home|recipe|edit|new|login|notfound>, SNAP_RECIPE=<slug>,
#   CSP_ENFORCE=1 (enforce the report-only CSP), DEBUG=1,
#   CDP_DEADLINE=<s> (shot.mjs's own limit; default about 15 s per screenshot).
#   Time limits here: SNAP_BUILD_TIMEOUT, SNAP_SHOT_TIMEOUT (s, default 600).
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
P="$(cd "$HERE/../../.." && pwd)"
name=${1:?usage: snap.sh <name> [outRoot]}
S=${2:-${SNAP_OUT:-/tmp/burnbook-snap}}
ENGINE=$(command -v podman || command -v docker)
PORT=8297
# Same image as dev.sh and CI (Node 22); pnpm via corepack, caches in the
# same named volumes as dev.sh so installs are fast
NODE_IMAGE="docker.io/library/node:22-alpine"
# Podman + SELinux enforcing (e.g. Fedora, checkout under /var/opt): containers
# can't write to the checkout without this. Changes no labels on the host.
SEC=(); case "$ENGINE" in *podman) SEC=(--security-opt label=disable);; esac

mkdir -p "$S"; S=$(cd "$S" && pwd)
rm -rf "$S/build-$name" "$S/shots-$name"; mkdir -p "$S/build-$name"

# Screenshot image (chromium + node + imagemagick); built once
$ENGINE image inspect shot:chromium >/dev/null 2>&1 \
  || $ENGINE build -t shot:chromium -f "$HERE/Containerfile" "$HERE" || exit 1

# Time limits, so a stuck step ends the run instead of hanging it: the build
# (SNAP_BUILD_TIMEOUT, default 600 s) and the screenshots (SNAP_SHOT_TIMEOUT,
# default 600 s; shot.mjs also stops itself, see cdp.mjs). --init lets the
# container's main process be stopped (as PID 1, node ignores SIGTERM).
BUILD_TIMEOUT=${SNAP_BUILD_TIMEOUT:-600}
SHOT_TIMEOUT=${SNAP_SHOT_TIMEOUT:-600}

cleanup() {
  $ENGINE kill snap-build snap-shot >/dev/null 2>&1
  $ENGINE stop -t 2 snap-srv >/dev/null 2>&1
  rmdir "$P/astro/.tmp-snap" 2>/dev/null
}
trap cleanup EXIT

# The build output is mounted inside /code (as .tmp-snap, gitignored, removed
# afterwards): Astro moves files from .astro/ into the output with rename(),
# which fails across mounts (EXDEV) if the output is a separate volume.
echo "building ($name)… log: $S/build-$name.log"
timeout -k 10 "$BUILD_TIMEOUT" $ENGINE run --rm --init --name snap-build "${SEC[@]}" \
  -v "$P/astro:/code" -v "$S/build-$name:/code/.tmp-snap" -w /code \
  -v burnbook-pnpm-store:/root/.local/share/pnpm/store \
  -v burnbook-corepack-cache:/root/.cache/node/corepack \
  -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 "$NODE_IMAGE" \
  sh -c "corepack enable && pnpm install --frozen-lockfile && pnpm exec astro build --outDir /code/.tmp-snap/dist" > "$S/build-$name.log" 2>&1
status=$?
if [ "$status" -eq 124 ] || [ "$status" -eq 137 ]; then echo "BUILD TIMED OUT after ${BUILD_TIMEOUT}s (SNAP_BUILD_TIMEOUT)"; exit 1; fi
[ "$status" -eq 0 ] || { echo "BUILD FAILED"; grep -iE "error" -A3 "$S/build-$name.log" | head -20; exit 1; }

$ENGINE run -d --rm --init --name snap-srv "${SEC[@]}" -e CSP_ENFORCE="${CSP_ENFORCE:-}" \
  -v "$HERE:/tools:ro" -v "$S/build-$name/dist:/site:ro" -p 127.0.0.1:$PORT:$PORT \
  shot:chromium node /tools/serve.mjs /site $PORT >/dev/null
for _ in $(seq 1 60); do curl -s -o /dev/null --max-time 5 http://127.0.0.1:$PORT/ && break; sleep 0.5; done

timeout -k 10 "$SHOT_TIMEOUT" $ENGINE run --rm --init --name snap-shot "${SEC[@]}" --network host \
  -e ONLY="${ONLY:-}" -e SNAP_RECIPE="${SNAP_RECIPE:-}" -e DEBUG="${DEBUG:-}" -e CDP_DEADLINE="${CDP_DEADLINE:-}" \
  -v "$HERE:/tools:ro" -v "$S:/out" shot:chromium \
  node --experimental-websocket /tools/shot.mjs http://127.0.0.1:$PORT "/out/shots-$name" 2>&1 \
  | grep -v "Warning\|trace-warnings"

echo "$(ls "$S/shots-$name" 2>/dev/null | wc -l) screenshots in $S/shots-$name"
