// Сторож батареї: читає напругу, відсіює короткі просідання і вмикає попередження.
// Напругу дає функція-читач (вказівник на функцію): на платі — АЦП, у тесті — заглушка (fake).
#ifndef BATTERY_GUARD_H
#define BATTERY_GUARD_H

#include <stdint.h>

#define BATTERY_LOW_MV_PER_CELL 3500       // нижче — LOW (час повертатися)
#define BATTERY_CRITICAL_MV_PER_CELL 3300  // нижче — CRITICAL (сідати негайно)
#define BATTERY_CONFIRM_SAMPLES 3          // стільки вимірів поспіль, щоб повірити

typedef uint16_t (*VoltageReader)(void);  // повертає напругу батареї в мілівольтах

typedef enum {
    BATTERY_OK = 0,
    BATTERY_LOW = 1,
    BATTERY_CRITICAL = 2,
} BatteryState;

typedef struct {
    VoltageReader read_mv;
    int cells;
    BatteryState state;
    BatteryState candidate;  // що показують останні виміри
    int candidate_count;     // скільки вимірів поспіль показують candidate
} BatteryGuard;

void battery_guard_init(BatteryGuard *g, VoltageReader read_mv, int cells);

// Один вимір. Стан стає гіршим лише після BATTERY_CONFIRM_SAMPLES вимірів поспіль (короткі просідання
// під навантаженням ігноруються) і назад до кращого не повертається. При переході в LOW або CRITICAL
// вмикає hal_led_set(true). cells <= 0 або read_mv == NULL — одразу CRITICAL (безпечніше).
BatteryState battery_guard_update(BatteryGuard *g);

#endif
