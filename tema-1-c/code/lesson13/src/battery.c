/* battery.c - реалізація функцій з battery.h (готовий код, приклад модуля). */
#include "battery.h"

/* Приватна функція модуля: static - не видно з інших .c файлів */
static double clamp(double value, double low, double high)
{
    if (value < low) {
        return low;
    }
    if (value > high) {
        return high;
    }
    return value;
}

int battery_percent(double pack_voltage, int cells)
{
    if (cells <= 0) {
        return 0;
    }
    const double EMPTY = 3.5;  /* В на банку */
    const double FULL = 4.2;   /* В на банку */
    double per_cell = pack_voltage / cells;
    double percent = clamp((per_cell - EMPTY) / (FULL - EMPTY) * 100.0, 0.0, 100.0);
    return (int)(percent + 0.5);  /* округлення до цілого */
}

const char *battery_status(int percent)
{
    if (percent >= 50) {
        return "OK";
    }
    if (percent >= 20) {
        return "LOW";
    }
    return "CRITICAL";
}
