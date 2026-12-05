#include "battery_guard.h"

#include <stddef.h>

#include "hal.h"

void battery_guard_init(BatteryGuard *g, VoltageReader read_mv, int cells)
{
    g->read_mv = read_mv;
    g->cells = cells;
    g->state = BATTERY_OK;
    g->candidate = BATTERY_OK;
    g->candidate_count = 0;
}

static BatteryState classify(int per_cell_mv)
{
    if (per_cell_mv < BATTERY_CRITICAL_MV_PER_CELL) {
        return BATTERY_CRITICAL;
    }
    if (per_cell_mv < BATTERY_LOW_MV_PER_CELL) {
        return BATTERY_LOW;
    }
    return BATTERY_OK;
}

BatteryState battery_guard_update(BatteryGuard *g)
{
    if (g->cells <= 0 || g->read_mv == NULL) {
        if (g->state != BATTERY_CRITICAL) {
            g->state = BATTERY_CRITICAL;
            hal_led_set(true);
        }
        return g->state;
    }
    BatteryState now = classify(g->read_mv() / g->cells);
    if (now == g->candidate) {
        g->candidate_count++;
    } else {
        g->candidate = now;
        g->candidate_count = 1;
    }
    if (g->candidate > g->state && g->candidate_count >= BATTERY_CONFIRM_SAMPLES) {
        g->state = g->candidate;
        hal_led_set(true);
    }
    return g->state;
}
