// Урок 8. Вправи: виправ помилки з buggy.c. Тести нижче — це регресійні тести до твого баг-репорту.
// Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// РОЗВ'ЯЗОК для викладача
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int g_failed = 0;
static void check(bool ok, const char *name)
{
    if (ok) {
        printf("[OK]   %s\n", name);
    } else {
        printf("[FAIL] %s\n", name);
        g_failed++;
    }
}

// Вправа 1 (★★). Заряд у відсотках для LiPo з cells банок.
// Специфікація: напруга на банку = millivolts / cells (у мілівольтах, ціле ділення);
// 3300 мВ і нижче = 0%, 4200 мВ і вище = 100%, між ними — лінійно, дробову частину відкинути:
//   percent = (per_cell_mv - 3300) * 100 / 900.
// cells <= 0 — повернути 0 (не ділити на нуль!).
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

// Вправа 2 (★). Напруга для екрана: завжди дві цифри після крапки: 12450 -> "12.45 V", 12050 -> "12.05 V".
void format_voltage(uint16_t millivolts, char *out, size_t size)
{
    snprintf(out, size, "%u.%02u V", millivolts / 1000u, millivolts % 1000u / 10u);
}

bool is_low_battery(int percent)
{
    return percent < 20;
}

// Допоміжна для тестів (готова): чи дає format_voltage очікуваний текст.
static bool voltage_text_is(uint16_t millivolts, const char *expected)
{
    char text[16];
    format_voltage(millivolts, text, sizeof(text));
    return strcmp(text, expected) == 0;
}

int main(void)
{
    // Регресійні тести до баг-репорту: значення з телеметрії, на яких помилка проявлялась.
    check(battery_percent(12600, 3) == 100, "1: 12.60 В, 3S (4.20 В/банку) -> 100%");
    check(battery_percent(12450, 3) == 94, "1: 12.45 В, 3S -> 94% (було 77%)");
    check(battery_percent(12050, 3) == 79, "1: 12.05 В, 3S -> 79%");
    check(battery_percent(11100, 3) == 44, "1: 11.10 В, 3S -> 44%");
    check(battery_percent(9900, 3) == 0, "1: 9.90 В (3.30 В/банку) -> 0%");
    check(battery_percent(9000, 3) == 0, "1: нижче 3.30 В/банку -> 0%, не від'ємне");
    check(battery_percent(12900, 3) == 100, "1: вище 4.20 В/банку (щойно з зарядки) -> 100%, не більше");
    check(battery_percent(16800, 4) == 100 && battery_percent(22200, 6) == 44, "1: 4S і 6S");
    check(battery_percent(12000, 0) == 0, "1: cells = 0 -> 0 (без ділення на нуль)");

    check(voltage_text_is(12450, "12.45 V"), "2: 12450 -> 12.45 V");
    check(voltage_text_is(12050, "12.05 V"), "2: 12050 -> 12.05 V (було 12.5 V)");
    check(voltage_text_is(9600, "9.60 V"), "2: 9600 -> 9.60 V");
    check(voltage_text_is(0, "0.00 V"), "2: 0 -> 0.00 V");

    check(is_low_battery(battery_percent(10500, 3)) == false, "3: 10.50 В, 3S (22%) — ще не LOW");
    check(is_low_battery(battery_percent(10200, 3)) == true, "3: 10.20 В, 3S (11%) — LOW");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
