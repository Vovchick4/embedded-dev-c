#!/usr/bin/env bash
# Завантажити MAVLink C library (c_library_v2) у code/third_party/c_library_v2.
# Це лише заголовні файли (.h): нічого збирати не треба, CMake просто вказує на цю папку.
#
#   ./scripts/get_mavlink.sh            — завантажити, якщо ще немає
#   ./scripts/get_mavlink.sh --update   — оновити до свіжої версії
#
# Папку third_party/ НЕ комітимо в git (вона в .gitignore): кожен завантажує сам.
# Альтернатива для свого репозиторію — git submodule:
#   git submodule add https://github.com/mavlink/c_library_v2 third_party/c_library_v2
set -e

CODE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$CODE_DIR/third_party/c_library_v2"
URL="https://github.com/mavlink/c_library_v2"

if [ -f "$DEST/ardupilotmega/mavlink.h" ]; then
    if [ "${1:-}" = "--update" ]; then
        echo "Оновлюю $DEST ..."
        rm -rf "$DEST"
    else
        echo "MAVLink C library вже є: $DEST"
        echo "(оновити: $0 --update)"
        exit 0
    fi
fi

if ! command -v git > /dev/null; then
    echo "Немає git. Встанови: sudo apt install git   (macOS: xcode-select --install)"
    exit 1
fi

mkdir -p "$CODE_DIR/third_party"
echo "Завантажую $URL ..."
# --depth 1: лише остання версія, без історії — у рази швидше
git clone --depth 1 "$URL" "$DEST"

if [ -f "$DEST/ardupilotmega/mavlink.h" ]; then
    echo "Готово: $DEST"
    echo "Далі: ./scripts/run.sh lesson03_connect"
else
    echo "Щось пішло не так: немає $DEST/ardupilotmega/mavlink.h"
    exit 1
fi
