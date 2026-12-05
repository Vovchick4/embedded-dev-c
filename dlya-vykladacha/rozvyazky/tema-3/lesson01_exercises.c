/*
 * Тема 3, урок 1. Вправи: закон Ома, резистор для світлодіода, дільник напруги.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

/* Вправа 1 (★): закон Ома. Струм I (ампери) = U (вольти) / R (оми).
   Якщо R <= 0 — поверни 0 (ділити на нуль не можна, а від'ємного опору не буває). */
static double current_amps(double volts, double ohms)
{
    if (ohms <= 0.0) {
        return 0.0;
    }
    return volts / ohms;
}

/* Вправа 2 (★): резистор для світлодіода. R = (Uживлення - Uсвітлодіода) / I.
   Струм передаємо в МІЛІамперах (10 мА = 0.010 А).
   Якщо струм <= 0 або напруги не вистачає (Uживлення <= Uсвітлодіода) — поверни 0. */
static double led_resistor_ohms(double supply_v, double led_v, double current_ma)
{
    if (current_ma <= 0.0 || supply_v <= led_v) {
        return 0.0;
    }
    return (supply_v - led_v) / (current_ma / 1000.0);
}

/* Вправа 3 (★★): вибрати резистор із ряду, що реально продається.
   Розрахунок дав, наприклад, 130 Ом — такого номіналу немає. Беремо НАЙБЛИЖЧИЙ БІЛЬШИЙ (або рівний)
   з масиву series (count елементів, відсортований за зростанням): струм стане трохи меншим — безпечно.
   Якщо всі номінали менші за потрібний (або масив порожній) — поверни 0. */
static double pick_standard_resistor(double needed_ohms, const double *series, size_t count)
{
    for (size_t i = 0; i < count; i++) {
        if (series[i] >= needed_ohms) {
            return series[i];
        }
    }
    return 0.0;
}

/* Вправа 4 (★★): дільник напруги. Uвих = Uвх * R2 / (R1 + R2).
   R1 — верхній резистор (до «+»), R2 — нижній (до GND). Якщо R1 + R2 <= 0 — поверни 0. */
static double divider_output(double vin, double r1, double r2)
{
    if (r1 + r2 <= 0.0) {
        return 0.0;
    }
    return vin * r2 / (r1 + r2);
}

/* Вправа 5 (★★): потужність на резисторі P = I * I * R (вати).
   Звичайний резистор на макетці витримує 0.25 Вт. Поверни true, якщо P <= max_watts. */
static bool resistor_power_ok(double current_a, double ohms, double max_watts)
{
    double p = current_a * current_a * ohms;
    return p <= max_watts;
}

/* Вправа 6 (★★★): чи безпечно подати вихід дільника на пін мікроконтролера з живленням 3.3 В?
   Безпечно, якщо напруга від 0 до 3.3 В включно (з допуском 0.05 В на неточність резисторів).
   На вхід дільника (r1 зверху, r2 знизу) подали vin. Використай divider_output(). */
static bool divider_safe_for_3v3(double vin, double r1, double r2)
{
    double out = divider_output(vin, r1, r2);
    return out >= 0.0 && out <= 3.3 + 0.05;
}

int main(void)
{
    check(near(current_amps(5.0, 1000.0), 0.005, 1e-9), "1: 5 В на 1 кОм = 5 мА");
    check(near(current_amps(3.3, 330.0), 0.01, 1e-9), "1: 3.3 В на 330 Ом = 10 мА");
    check(current_amps(5.0, 0.0) == 0.0, "1: опір 0 -> 0, а не ділення на нуль");

    check(near(led_resistor_ohms(5.0, 2.0, 10.0), 300.0, 1e-6), "2: 5 В, червоний LED 2 В, 10 мА -> 300 Ом");
    check(near(led_resistor_ohms(3.3, 2.0, 10.0), 130.0, 1e-6), "2: 3.3 В, червоний LED, 10 мА -> 130 Ом");
    check(led_resistor_ohms(3.3, 3.2, 0.0) == 0.0, "2: струм 0 -> 0");
    check(led_resistor_ohms(3.3, 3.4, 10.0) == 0.0, "2: синій LED 3.4 В від 3.3 В не засвітиться -> 0");

    const double e12[] = {100, 120, 150, 180, 220, 270, 330, 390, 470, 560, 680, 820, 1000};
    const size_t n = sizeof e12 / sizeof e12[0];
    check(pick_standard_resistor(130.0, e12, n) == 150.0, "3: 130 Ом -> беремо 150 Ом");
    check(pick_standard_resistor(330.0, e12, n) == 330.0, "3: рівно 330 -> 330");
    check(pick_standard_resistor(5000.0, e12, n) == 0.0, "3: 5 кОм немає в наборі -> 0");
    check(pick_standard_resistor(10.0, NULL, 0) == 0.0, "3: порожній набір -> 0");

    check(near(divider_output(5.0, 10000.0, 10000.0), 2.5, 1e-9), "4: 10к/10к ділить навпіл");
    check(near(divider_output(12.6, 33000.0, 10000.0), 2.9302, 1e-3), "4: 3S LiPo 12.6 В через 33к/10к ~ 2.93 В");
    check(divider_output(5.0, 0.0, 0.0) == 0.0, "4: обидва 0 -> 0");

    check(resistor_power_ok(0.01, 330.0, 0.25), "5: 10 мА через 330 Ом — 0.033 Вт, норм");
    check(!resistor_power_ok(0.1, 100.0, 0.25), "5: 100 мА через 100 Ом — 1 Вт, резистор згорить");

    check(divider_safe_for_3v3(12.6, 33000.0, 10000.0), "6: 3S через 33к/10к — безпечно");
    check(!divider_safe_for_3v3(12.6, 10000.0, 10000.0), "6: 3S через 10к/10к = 6.3 В — СПАЛИШ пін");
    check(!divider_safe_for_3v3(5.0, 0.0, 10000.0), "6: 5 В напряму (R1 = 0) — небезпечно");
    check(divider_safe_for_3v3(3.3, 0.0, 10000.0), "6: 3.3 В напряму — можна");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
