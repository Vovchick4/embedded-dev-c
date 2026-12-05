/* battery.c - реалізація модуля "батарея". */
#include "battery.h"

/* static: ця функція ПРИВАТНА, її видно лише всередині battery.c */
static int clamp(int value, int low, int high)
{
    if (value < low) {
        return low;
    }
    if (value > high) {
        return high;
    }
    return value;
}

void battery_init(Battery *b, int cells, int capacity_mah)
{
    b->cells = cells;              /* b->cells - те саме, що (*b).cells */
    b->capacity_mah = capacity_mah > 0 ? capacity_mah : 0;
    b->used_mah = 0;
}

void battery_consume(Battery *b, int mah)
{
    b->used_mah = clamp(b->used_mah + mah, 0, b->capacity_mah);
}

int battery_percent(const Battery *b)
{
    if (b->capacity_mah == 0) {
        return 0;
    }
    int left = b->capacity_mah - b->used_mah;
    return clamp(left * 100 / b->capacity_mah, 0, 100);
}

bool battery_is_low(const Battery *b)
{
    return battery_percent(b) < 30;
}
