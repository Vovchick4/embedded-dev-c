// Монітор батареї LiPo (виправлена версія з уроку 8).
#ifndef BATTERY_H
#define BATTERY_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// Заряд 0..100 %: 3300 мВ на банку = 0 %, 4200 мВ = 100 %, лінійно. cells <= 0 -> 0.
int battery_percent(uint16_t millivolts, int cells);

// "12.45 V" — завжди дві цифри після крапки (у буфер out розміром size).
void format_voltage(uint16_t millivolts, char *out, size_t size);

// Чи пора попереджати оператора (менше 20 %).
bool is_low_battery(int percent);

#endif
