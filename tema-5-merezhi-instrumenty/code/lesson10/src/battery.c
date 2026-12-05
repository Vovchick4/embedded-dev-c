#include "battery.h"

#include <stdio.h>

int battery_percent(uint16_t millivolts, int cells)
{
    if (cells <= 0) {
        return 0;
    }
    const int per_cell_mv = millivolts / cells;
    if (per_cell_mv <= 3300) {
        return 0;
    }
    if (per_cell_mv >= 4200) {
        return 100;
    }
    return (per_cell_mv - 3300) * 100 / 900;
}

void format_voltage(uint16_t millivolts, char *out, size_t size)
{
    snprintf(out, size, "%u.%02u V", millivolts / 1000u, millivolts % 1000u / 10u);
}

bool is_low_battery(int percent)
{
    return percent < 20;
}
