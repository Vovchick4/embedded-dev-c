#!/usr/bin/env bash
# Зібрати і запустити «уявний» пульт (коли плати немає). Надрукує порт, наприклад /dev/pts/5.
# (виконувати з папки pc/)
set -e
cd "$(dirname "$0")/.."
cmake -S . -B build > /dev/null
cmake --build build --target fake_pult > /dev/null
./build/fake_pult
