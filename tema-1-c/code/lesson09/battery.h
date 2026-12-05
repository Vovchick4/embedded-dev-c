/* battery.h - модуль "батарея": тип Battery і функції для роботи з ним.
   Це ПУБЛІЧНИЙ інтерфейс: усе, що інші файли можуть використовувати. */
#ifndef BATTERY_H
#define BATTERY_H

#include <stdbool.h>

typedef struct {
    int cells;          /* кількість банок (4 для 4S) */
    int capacity_mah;   /* ємність, мА·год */
    int used_mah;       /* скільки вже витрачено, мА·год */
} Battery;

/* Підготувати батарею до роботи: повна, нічого не витрачено. */
void battery_init(Battery *b, int cells, int capacity_mah);

/* Витратити mah мА·год (не більше, ніж є). */
void battery_consume(Battery *b, int mah);

/* Залишок заряду у відсотках 0..100. */
int battery_percent(const Battery *b);

/* Чи час повертатися (заряд нижче 30%). */
bool battery_is_low(const Battery *b);

#endif /* BATTERY_H */
