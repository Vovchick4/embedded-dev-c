// Урок 8. Програма з помилками (навмисно!): монітор батареї для наземної станції.
// Отримує напругу з телеметрії (SYS_STATUS.voltage_battery, мілівольти) і показує заряд LiPo.
// Твоя задача: запустити, помітити дивне, написати баг-репорт і виправлення (див. урок).
// Збірка: gcc -std=c11 -Wall -Wextra buggy.c -o buggy && ./buggy
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

// Заряд у відсотках: 3.30 В на банку = 0%, 4.20 В = 100%, між ними — лінійно.
int battery_percent(uint16_t millivolts, int cells)
{
    float volts = millivolts / 1000;
    float per_cell = volts / cells;
    int percent = (int)((per_cell - 3.3f) / (4.2f - 3.3f) * 100);
    return percent;
}

// Напруга для екрана: 12450 -> "12.45 V" (у буфер out розміром size)
void format_voltage(uint16_t millivolts, char *out, size_t size)
{
    snprintf(out, size, "%u.%u V", millivolts / 1000u, millivolts % 1000u / 10u);
}

bool is_low_battery(int percent)
{
    return percent < 20;
}

int main(void)
{
    const int cells = 3;  // LiPo 3S
    const uint16_t samples[] = {12600, 12450, 12050, 11700, 11100, 10500, 9900, 9600};
    printf("Батарея %dS\n", cells);
    printf("напруга     заряд  стан\n");
    for (size_t i = 0; i < sizeof(samples) / sizeof(samples[0]); i++) {
        int percent = battery_percent(samples[i], cells);
        char text[16];
        format_voltage(samples[i], text, sizeof(text));
        printf("%s    %d%%   %s\n", text, percent, is_low_battery(percent) ? "LOW" : "ok");
    }
    return 0;
}
