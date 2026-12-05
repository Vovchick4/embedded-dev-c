#!/usr/bin/env bash
# Зібрати і запустити міст пульт <-> дрон.
#   ./scripts/run.sh                 пульт на /dev/ttyACM0
#   ./scripts/run.sh /dev/ttyACM1    інший порт
#   ./scripts/run.sh /dev/pts/5      «уявний» пульт (fake_pult)
# (виконувати з папки pc/)
set -e
cd "$(dirname "$0")/.."
cmake -S . -B build > /dev/null
cmake --build build --target pult_bridge
echo "================ запуск pult_bridge ================"
./build/pult_bridge "$@"
