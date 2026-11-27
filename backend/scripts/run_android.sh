#!/usr/bin/env bash
set -euo pipefail

mode=$1
mobile_dir=$2
launcher=$3
port=$4
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}
adb="$sdk/platform-tools/adb"

if [[ ! -f "$mobile_dir/pubspec.yaml" ]]; then
    printf 'Flutter app not found at %s. Set SUKOON_MOBILE_DIR.\n' "$mobile_dir" >&2
    exit 1
fi
if [[ ! -x "$launcher" || ! -x "$adb" ]]; then
    printf 'Android launcher or ADB not found. Check SUKOON_ANDROID_LAUNCHER and ANDROID_HOME.\n' >&2
    exit 1
fi

flutter_args=(run --debug --flavor "$mode")
if [[ $mode == dev ]]; then
    if [[ ! $port =~ ^[1-9][0-9]{0,4}$ ]] || ((port > 65535)); then
        printf 'Set SUKOON_LOCAL_PORT to a valid TCP port.\n' >&2
        exit 1
    fi

    python=(pipenv run python)
    if [[ -n ${SUKOON_BACKEND_PYTHON:-} ]]; then
        python=("$SUKOON_BACKEND_PYTHON")
    elif [[ -x "$root/backend/.venv/bin/python" ]]; then
        python=("$root/backend/.venv/bin/python")
    elif [[ -x "$HOME/.local/opt/sokoun-backend/bin/python" ]]; then
        python=("$HOME/.local/opt/sokoun-backend/bin/python")
    fi

    cd "$root/backend"
    # Match Uvicorn's socket reuse so closed connections do not block a restart.
    "${python[@]}" - "$port" <<'PYTHON'
import errno
import socket
import sys

port = int(sys.argv[1])
with socket.socket() as listener:
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        listener.bind(("127.0.0.1", port))
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            sys.exit(f"Cannot bind the local Sukoon API to 127.0.0.1:{port}: {error.strerror}")
        sys.exit(
            f"Port {port} is already in use. "
            "If Sukoon is already running, quit its Flutter session with q before restarting. "
            "If another service owns the port, choose a free SUKOON_LOCAL_PORT "
            "(for example, make sukoon-local SUKOON_LOCAL_PORT=8001)."
        )
PYTHON
    export DJANGO_SETTINGS_MODULE=config.settings.local_sqlite
    "${python[@]}" manage.py migrate --noinput
    "${python[@]}" -m uvicorn config.asgi:application --host 127.0.0.1 --port "$port" &
    server_pid=$!
    reverse_device=
    cleanup() {
        if [[ -n $reverse_device ]]; then
            "$adb" -s "$reverse_device" reverse --remove "tcp:$port" >/dev/null 2>&1 || true
        fi
        kill "$server_pid" 2>/dev/null || true
        wait "$server_pid" 2>/dev/null || true
    }
    trap cleanup EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM

    base_url="http://127.0.0.1:$port/api/v1/"
    ready=false
    for ((attempt=0; attempt<30; attempt++)); do
        kill -0 "$server_pid" 2>/dev/null || exit 1
        if curl -fsS --max-time 2 "${base_url}homepage/" -o /dev/null 2>/dev/null; then
            ready=true
            break
        fi
        sleep 1
    done
    if [[ $ready != true ]]; then
        printf 'The local Sukoon API did not become ready at %s\n' "$base_url" >&2
        exit 1
    fi
    flutter_args+=("--dart-define=SOKOUN_CAPTURE_API_BASE_URL=$base_url")
fi

printf 'Waiting for the Android emulator…\n'
serial=$("$launcher" --boot-only)
printf 'Android is ready on %s.\n' "$serial"
if [[ $mode == dev ]]; then
    "$adb" -s "$serial" reverse --no-rebind "tcp:$port" "tcp:$port" >/dev/null
    reverse_device=$serial
fi

cd "$mobile_dir"
printf 'Starting Flutter (%s flavor)…\n' "$mode"
if [[ $mode == prod ]]; then
    exec "${FLUTTER:-flutter}" "${flutter_args[@]}" -d "$serial"
fi
"${FLUTTER:-flutter}" "${flutter_args[@]}" -d "$serial"
