/*
 * Тема 3, урок 6. Вправи: АЦП, дільник батареї, заряд LiPo, фільтр EMA, гістерезис, час перетворення.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

/* Вправа 1 (★): сире значення АЦП -> вольти. Роздільність bits (12 -> максимум 4095):
   U = raw * vref / (2^bits - 1). */
static double adc_to_volts(uint32_t raw, int bits, double vref)
{
    uint32_t max = (1U << bits) - 1U;
    return raw * vref / max;
}

/* Вправа 2 (★★): напруга батареї за напругою на виході дільника (r_top зверху, r_bottom знизу):
   Uбат = Uвих * (r_top + r_bottom) / r_bottom. Якщо r_bottom <= 0 — поверни 0. */
static double battery_volts(double v_out, double r_top, double r_bottom)
{
    if (r_bottom <= 0.0) {
        return 0.0;
    }
    return v_out * (r_top + r_bottom) / r_bottom;
}

/* Вправа 3 (★★): відсоток заряду LiPo (спрощено, лінійно за напругою однієї банки):
   3.5 В на банку = 0 %, 4.2 В = 100 %, обмеж 0..100, округли до найближчого цілого.
   cells == 0 -> 0. */
static int lipo_percent(double pack_volts, int cells)
{
    if (cells <= 0) {
        return 0;
    }
    double cell = pack_volts / cells;
    double p = (cell - 3.5) / (4.2 - 3.5) * 100.0;
    if (p < 0.0) {
        p = 0.0;
    }
    if (p > 100.0) {
        p = 100.0;
    }
    return (int)(p + 0.5);
}

/* Вправа 4 (★★): експоненційний фільтр (EMA) — ще простіший за ковзне середнє, без буфера:
   нове = старе + alpha * (вимір - старе), alpha 0..1. */
static double ema_step(double prev, double sample, double alpha)
{
    return prev + alpha * (sample - prev);
}

/* Вправа 5 (★★★): попередження «низький заряд» з гістерезисом (щоб не «блимало» на межі).
   Якщо попередження НЕ горить — вмикаємо, коли напруга банки < threshold.
   Якщо горить — вимикаємо лише коли напруга >= threshold + hysteresis. Поверни новий стан. */
static bool low_battery_warning(bool active, double cell_v, double threshold, double hysteresis)
{
    if (!active) {
        return cell_v < threshold;
    }
    return cell_v < threshold + hysteresis;
}

/* Вправа 6 (★★): час одного перетворення АЦП STM32F4 у мікросекундах:
   (sampling_cycles + 12) / f_adc. Наприклад, ADC_SAMPLETIME_480CYCLES при 21 МГц.
   Якщо f_adc == 0 — поверни 0. */
static double adc_conversion_us(uint32_t sampling_cycles, uint32_t f_adc_hz)
{
    if (f_adc_hz == 0U) {
        return 0.0;
    }
    return (sampling_cycles + 12U) * 1e6 / f_adc_hz;
}

int main(void)
{
    check(near(adc_to_volts(0, 12, 3.3), 0.0, 1e-9), "1: 0 -> 0 В");
    check(near(adc_to_volts(4095, 12, 3.3), 3.3, 1e-9), "1: 4095 -> 3.3 В");
    check(near(adc_to_volts(2048, 12, 3.3), 1.6504, 1e-3), "1: 2048 -> ~1.65 В");
    check(near(adc_to_volts(1023, 10, 5.0), 5.0, 1e-9), "1: Arduino Uno 10 біт, 5 В");

    check(near(battery_volts(2.93, 33000, 10000), 12.599, 1e-3), "2: 2.93 В на дільнику 33к/10к -> 12.6 В");
    check(near(battery_volts(1.0, 10000, 10000), 2.0, 1e-9), "2: дільник навпіл");
    check(battery_volts(1.0, 10000, 0) == 0.0, "2: r_bottom 0 -> 0");

    check(lipo_percent(12.6, 3) == 100, "3: 12.6 В (3S) = 100%");
    check(lipo_percent(10.5, 3) == 0, "3: 10.5 В (3.5 В/банка) = 0%");
    check(lipo_percent(11.55, 3) == 50, "3: 3.85 В/банка = 50%");
    check(lipo_percent(9.0, 3) == 0 && lipo_percent(13.0, 3) == 100, "3: межі обмежуються");
    check(lipo_percent(12.0, 0) == 0, "3: 0 банок -> 0");

    check(near(ema_step(10.0, 20.0, 0.5), 15.0, 1e-9), "4: alpha 0.5 — посередині");
    check(near(ema_step(10.0, 20.0, 0.0), 10.0, 1e-9), "4: alpha 0 — нове значення ігнорується");
    check(near(ema_step(10.0, 20.0, 1.0), 20.0, 1e-9), "4: alpha 1 — без фільтра");
    double v = 0.0;
    for (int i = 0; i < 50; i++) {
        v = ema_step(v, 12.0, 0.2);
    }
    check(near(v, 12.0, 0.1), "4: за 50 кроків фільтр «доходить» до 12");

    check(low_battery_warning(false, 3.45, 3.5, 0.1), "5: 3.45 < 3.5 -> увімкнути");
    check(!low_battery_warning(false, 3.55, 3.5, 0.1), "5: 3.55 — ще норма");
    check(low_battery_warning(true, 3.55, 3.5, 0.1), "5: вже горить, 3.55 < 3.6 -> лишається");
    check(!low_battery_warning(true, 3.65, 3.5, 0.1), "5: піднялася до 3.65 -> вимкнути");

    check(near(adc_conversion_us(480, 21000000), 23.43, 0.01), "6: 480 тактів при 21 МГц ~ 23.4 мкс");
    check(near(adc_conversion_us(3, 21000000), 0.714, 0.001), "6: найкоротша вибірка 3 такти ~ 0.71 мкс");
    check(adc_conversion_us(480, 0) == 0.0, "6: f = 0 -> 0");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
