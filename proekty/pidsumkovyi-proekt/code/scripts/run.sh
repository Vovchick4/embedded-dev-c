#!/usr/bin/env bash
# Зібрати і запустити одну програму проєкту.
#   ./scripts/run.sh tests
#   ./scripts/run.sh plan maps/misto.txt
#   ./scripts/run.sh fly
# (виконувати з папки code/)
set -e
cd "$(dirname "$0")/.."
if [ -z "$1" ]; then
  echo "Вкажи програму: plan, tests, fly, final_task"
  exit 1
fi
PROGRAM="$1"
shift
cmake -S . -B build > /dev/null
cmake --build build --target "$PROGRAM"
echo "================ запуск $PROGRAM ================"
./build/"$PROGRAM" "$@"
