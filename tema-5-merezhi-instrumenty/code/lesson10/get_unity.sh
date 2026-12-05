#!/usr/bin/env bash
# Урок 10. Завантажити тестовий фреймворк Unity (ThrowTheSwitch) у third_party/Unity.
# Версія зафіксована тегом — у всіх (і в CI) однаковий Unity. Повторний запуск нічого не ламає.
set -euo pipefail

UNITY_TAG="v2.6.1"
DEST="$(cd "$(dirname "$0")" && pwd)/third_party/Unity"

if [ -f "$DEST/src/unity.c" ]; then
    echo "Unity уже є: $DEST"
    exit 0
fi
mkdir -p "$(dirname "$DEST")"
git -c advice.detachedHead=false clone --depth 1 --branch "$UNITY_TAG" https://github.com/ThrowTheSwitch/Unity.git "$DEST"
echo "Готово: Unity $UNITY_TAG у $DEST"
