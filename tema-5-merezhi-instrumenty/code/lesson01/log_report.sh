#!/usr/bin/env bash
# Урок 1. Звіт по логу телеметрії.
# Використання: ./log_report.sh telemetry.log [мінімум_супутників]
# Код виходу: 0 — помилок у лозі немає, 1 — є ERROR, 2 — неправильний виклик.
set -euo pipefail

if [ $# -lt 1 ]; then
    echo "Використання: $0 <файл_логу> [мінімум_супутників]" >&2
    exit 2
fi

LOG="$1"
MIN_SATS="${2:-8}"   # другий аргумент, якщо не задано — 8

if [ ! -f "$LOG" ]; then
    echo "Файл не знайдено: $LOG" >&2
    exit 2
fi

total=$(wc -l < "$LOG")
errors=$(grep -c "ERROR" "$LOG" || true)   # grep повертає 1, якщо нічого не знайшов
warnings=$(grep -c "WARN" "$LOG" || true)
min_batt=$(grep "TELEM" "$LOG" | awk '{print $6}' | cut -d= -f2 | sort -n | head -1)

echo "Лог:          $LOG"
echo "Рядків:       $total"
echo "Попереджень:  $warnings"
echo "Помилок:      $errors"
echo "Мін. напруга: $min_batt В"

echo "Помилки за підсистемами:"
grep "ERROR" "$LOG" | awk '{print $4}' | sort | uniq -c || true

echo "Секунди з супутниками < $MIN_SATS:"
# while read розбиває рядок на слова; "_" — слова, які нам не потрібні (дата, рівень, ...)
grep "TELEM" "$LOG" | while read -r _ time _ _ _ _ sats; do
    count="${sats#sats=}"       # відрізати "sats=" спереду
    if [ "$count" -lt "$MIN_SATS" ]; then
        echo "  $time $sats"
    fi
done

if [ "$errors" -gt 0 ]; then
    echo "РЕЗУЛЬТАТ: є помилки"
    exit 1
fi
echo "РЕЗУЛЬТАТ: OK"
