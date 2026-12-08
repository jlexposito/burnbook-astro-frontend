#!/usr/bin/env bash
set -euo pipefail

# Frontend development container
#
# - Uses Podman when it is installed, Docker otherwise; stops if neither is.
# - Binds Astro's internal port 4321 to host port 8300 when available.
# - If 8300 is already in use, shows what holds it (a container or a process)
#   and asks whether to stop it; --force / -f stops it without asking.
#   Declining (or not being able to stop it) falls back to a random port.
# - On vpsnew, the port is bound only to the Tailscale IPv4 address.
# - Mounts ./astro into /code so source changes are reflected immediately.
# - Runs the stock node image (same Node major version as CI), with pnpm
#   enabled through corepack; --pull / -p fetches a newer copy of the image
#   first. The pnpm store and corepack's copy of pnpm live in named volumes,
#   so neither is downloaded again on every start.
# - Installs dependencies and starts Astro in development mode by default,
#   or starts an interactive /bin/sh shell when --shell / -s is passed.
#   --preview builds the production site and serves it with `astro preview`
#   instead (what gets deployed, minus Cloudflare).
#   Astro runs with --ignore-lock: every container's main process is PID 1, so
#   the lock file left by the previous container (.astro/dev.json) would make a
#   new one think a server is already running. (Astro's own --force gets past
#   that too, but also throws away the content cache, so startup is slower.)
# - Prints the selected host port before starting the container.

SHELL_ONLY=false
PREVIEW=false
FORCE=false
PULL=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --shell|-s)
      SHELL_ONLY=true
      shift
      ;;
    --preview)
      PREVIEW=true
      shift
      ;;
    --force|-f)
      FORCE=true
      shift
      ;;
    --pull|-p)
      PULL=true
      shift
      ;;
    -h|--help)
      echo "Usage: $0 [--shell|-s] [--preview] [--force|-f] [--pull|-p]"
      echo "  -s, --shell   open a shell in the container instead of starting Astro"
      echo "      --preview build the production site and serve it instead of the dev server"
      echo "  -f, --force   stop whatever is using port 8300 without asking"
      echo "  -p, --pull    fetch a newer node image before starting"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

PREFERRED_PORT=8300

if command -v podman >/dev/null 2>&1; then
    CONTAINER_CMD="podman"
elif command -v docker >/dev/null 2>&1; then
    CONTAINER_CMD="docker"
else
    echo "Neither podman nor docker is installed: install one of them to run the dev container." >&2
    exit 127
fi

if [[ "$(hostname)" == "vpsnew" ]]; then
    BIND_HOST=$(tailscale ip -4)
else
    BIND_HOST=""
fi

# True when $1 can be bound on $BIND_HOST (i.e. nothing is listening there)
port_is_free() {
    python3 -c "import socket; s=socket.socket(); s.bind(('$BIND_HOST', $1)); s.close()" 2>/dev/null
}

# Containers (of $CONTAINER_CMD) publishing $PREFERRED_PORT, as "id<TAB>name"
containers_on_port() {
    $CONTAINER_CMD ps --format '{{.ID}}	{{.Names}}	{{.Ports}}' 2>/dev/null \
        | awk -F'\t' -v p=":$PREFERRED_PORT->" 'index($3, p) { print $1 "\t" $2 }'
}

# PIDs of processes listening on $PREFERRED_PORT (only those we may inspect)
pids_on_port() {
    ss -ltnpH "sport = :$PREFERRED_PORT" 2>/dev/null \
        | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u
}

# If the preferred port is taken, offer to stop whatever holds it
# (or do it straight away with --force). Declining falls back to a random port.
free_preferred_port() {
    port_is_free "$PREFERRED_PORT" && return 0

    local containers pids
    containers=$(containers_on_port)
    # A container's port is held by its runtime's helper process
    # (rootlessport / docker-proxy): stop the container, not that process.
    if [ -z "$containers" ]; then
        pids=$(pids_on_port)
    fi

    echo "Port $PREFERRED_PORT is already in use by:"
    if [ -n "$containers" ]; then
        while IFS=$'\t' read -r id name; do
            echo "  - $CONTAINER_CMD container $name ($id)"
        done <<< "$containers"
    elif [ -n "$pids" ]; then
        for pid in $pids; do
            echo "  - PID $pid: $(ps -o args= -p "$pid" 2>/dev/null || echo '?')"
        done
    else
        echo "  - an unknown process (probably owned by another user; not allowed to see or stop it)"
        return 1
    fi

    if [ "$FORCE" != true ]; then
        local answer=""
        if [ -t 0 ]; then
            read -r -p "Stop it to use port $PREFERRED_PORT? [y/N] " answer
        fi
        [[ "$answer" =~ ^[Yy]([Ee][Ss])?$ ]] || return 1
    fi

    if [ -n "$containers" ]; then
        cut -f1 <<< "$containers" | xargs $CONTAINER_CMD stop >/dev/null
    else
        # shellcheck disable=SC2086
        kill $pids 2>/dev/null || true
        for _ in $(seq 1 10); do
            port_is_free "$PREFERRED_PORT" && break
            sleep 0.5
        done
        # shellcheck disable=SC2086
        port_is_free "$PREFERRED_PORT" || kill -9 $pids 2>/dev/null || true
    fi

    # Give the port a moment to be released
    for _ in $(seq 1 10); do
        port_is_free "$PREFERRED_PORT" && { echo "Stopped. Port $PREFERRED_PORT is free."; return 0; }
        sleep 0.5
    done
    echo "Could not free port $PREFERRED_PORT." >&2
    return 1
}

if [ -n "$BIND_HOST" ] || [[ "$(hostname)" != "vpsnew" ]]; then
    if free_preferred_port; then
        FRONTEND_PORT=$PREFERRED_PORT
    else
        FRONTEND_PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("", 0)); print(s.getsockname()[1]); s.close()')
        echo "Using random port $FRONTEND_PORT instead."
    fi
else
    FRONTEND_PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("", 0)); print(s.getsockname()[1]); s.close()')
fi

if [[ "$(hostname)" == "vpsnew" ]]; then
    PORT_OPTION=("-p" "$BIND_HOST:$FRONTEND_PORT:4321")
else
    PORT_OPTION=("-p" "$FRONTEND_PORT:4321")
fi
NETWORK_OPTION=()

# Podman with SELinux enforcing (e.g. Fedora): the checkout's label (usr_t
# under /var/opt) doesn't let containers write to it, so pnpm install fails
# with "Permission denied". label=disable turns off SELinux separation for
# this container only and changes no labels on the host files.
SECURITY_OPTION=()
[ "$CONTAINER_CMD" = podman ] && SECURITY_OPTION=(--security-opt label=disable)

# Formats the message so it always fits a fixed-width box
formatted_msg_2=$(printf "Visit %-30s" "http://$(hostname):$FRONTEND_PORT")

echo -e "\n\033[1;36m┌──────────────────────────────────────────┐\033[0m"
if [ "$PREVIEW" = true ]; then
    echo -e "\033[1;36m│  Production preview (builds first)       │\033[0m"
else
    echo -e "\033[1;36m│  Development server started              │\033[0m"
fi
echo -e "\033[1;36m│                                          │\033[0m"
echo -e "\033[1;36m│  ${formatted_msg_2}    │\033[0m"
echo -e "\033[1;36m└──────────────────────────────────────────┘\033[0m"
echo

# Same Node major version as CI (.github/workflows/update-content.yml)
NODE_IMAGE="docker.io/library/node:22-alpine"
[ "$PULL" = true ] && $CONTAINER_CMD pull "$NODE_IMAGE"

# Vite only answers requests whose Host header it knows (DNS-rebinding
# protection): IP addresses and localhost always work, names must be allowed.
# Allow the names this machine is reached by, whichever machine it is:
# its short and full hostname and, with Tailscale, its MagicDNS name.
allowed_hosts() {
    {
        hostname
        hostname -f 2>/dev/null || true
        if command -v tailscale >/dev/null 2>&1; then
            tailscale status --self --json 2>/dev/null \
                | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))' 2>/dev/null \
                || true
        fi
    } | tr '[:upper:]' '[:lower:]' | grep -v '^$' | sort -u | paste -sd, -
}
ALLOWED_HOSTS=$(allowed_hosts)

# corepack ships with node and provides pnpm without a global npm install
SETUP="corepack enable"
if [ "$SHELL_ONLY" = true ]; then
    CONTAINER_CMD_ARGS=(/bin/sh -c "$SETUP && exec /bin/sh")
elif [ "$PREVIEW" = true ]; then
    CONTAINER_CMD_ARGS=(/bin/sh -c "$SETUP && pnpm install && pnpm run build && exec pnpm run preview --host 0.0.0.0 --port 4321 --allowed-hosts '$ALLOWED_HOSTS'")
else
    CONTAINER_CMD_ARGS=(/bin/sh -c "$SETUP && pnpm install && exec pnpm run dev --ignore-lock --host 0.0.0.0 --allowed-hosts '$ALLOWED_HOSTS'")
fi

$CONTAINER_CMD run -it --rm \
    -v "$(pwd)/astro:/code" \
    -w /code \
    "${PORT_OPTION[@]}" \
    "${NETWORK_OPTION[@]}" \
    "${SECURITY_OPTION[@]}" \
    -v burnbook-pnpm-store:/root/.local/share/pnpm/store \
    -v burnbook-corepack-cache:/root/.cache/node/corepack \
    -e HOST=0.0.0.0 \
    -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    "$NODE_IMAGE" \
    "${CONTAINER_CMD_ARGS[@]}"