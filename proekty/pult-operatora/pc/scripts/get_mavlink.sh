#!/usr/bin/env bash
# Завантажити MAVLink C library (лише заголовки) у third_party/c_library_v2.
# Потрібно один раз перед уроком 4 (міст). У Git цю папку НЕ комітимо (вона в .gitignore).
#   ./scripts/get_mavlink.sh
# (виконувати з папки pc/)
set -e
cd "$(dirname "$0")/.."
if [ -f third_party/c_library_v2/ardupilotmega/mavlink.h ]; then
    echo "MAVLink C library вже є: third_party/c_library_v2"
    exit 0
fi
mkdir -p third_party
git clone --depth 1 https://github.com/mavlink/c_library_v2 third_party/c_library_v2
rm -rf build    # щоб CMake заново побачив бібліотеку
echo "Готово. Тепер збирається й pult_bridge."
