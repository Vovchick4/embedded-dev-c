#!/usr/bin/env bash
# Зібрати і запустити одну програму теми 4.
#
#   ./scripts/run.sh <ціль> [аргументи програми...]
#   ./scripts/run.sh lesson03_connect
#   ./scripts/run.sh lesson04_telemetry tcp:127.0.0.1:5762
#   ./scripts/run.sh lesson04_telemetry serial:/dev/ttyAMA0:921600     (Raspberry Pi, урок 8)
#   ./scripts/run.sh lesson07_params WPNAV_SPEED 800
#   ./scripts/run.sh lesson09_sitl_test --battery
#
# Змінні середовища (необов'язково):
#   BUILD_DIR    — куди збирати (за замовчуванням code/build)
#   MAVLINK_DIR  — своя копія c_library_v2 (за замовчуванням code/third_party/c_library_v2)
set -e

if [ $# -lt 1 ]; then
    echo "Використання: $0 <ціль> [аргументи...]"
    echo "Цілі: lesson03_connect lesson04_telemetry lesson05_takeoff_land lesson05_goto"
    echo "      lesson06_route lesson06_geofence_check lesson06_mission_upload"
    echo "      lesson07_params lesson09_sitl_test"
    echo "      lesson04_dashboard_todo lesson06_battery_rtl_todo"
    exit 1
fi

TARGET="$1"
shift

# Папка code/ (на рівень вище за scripts/), хоч звідки запустили скрипт
CODE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_DIR="${BUILD_DIR:-$CODE_DIR/build}"

if [ -z "${MAVLINK_DIR:-}" ] && [ ! -f "$CODE_DIR/third_party/c_library_v2/ardupilotmega/mavlink.h" ]; then
    echo "MAVLink C library ще не завантажено — завантажую (один раз) ..."
    "$CODE_DIR/scripts/get_mavlink.sh"
fi

CMAKE_ARGS=()
if [ -n "${MAVLINK_DIR:-}" ]; then
    CMAKE_ARGS=("-DMAVLINK_DIR=$MAVLINK_DIR")
fi

cmake -S "$CODE_DIR" -B "$BUILD_DIR" "${CMAKE_ARGS[@]}" > /dev/null
cmake --build "$BUILD_DIR" --target "$TARGET" -j 4 > /dev/null

echo "=== Запускаю $TARGET $* ==="
"$BUILD_DIR/$TARGET" "$@"
