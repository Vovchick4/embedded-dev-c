/* Тема 4, урок 8. Вправи: електроніка дрона і Raspberry Pi.
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson08_exercises.c -o ex08 -lm && ./ex08
 */
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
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

/* ★ Вправа 1. Скільки банок (S) у LiPo за напругою повної батареї? Повна банка — 4.2 В.
 * Правило: n = ceil((voltage - 0.2) / 4.2). Напруга <= 0 — 0.
 * І напруга на одну банку (cells <= 0 — 0). 4S LiPo X500: 16.8 В повна, 14.8 номінал. */
int cell_count(double voltage)
{
    /* TODO */
    (void)voltage;
    return -1;
}

double cell_voltage(double voltage, int cells)
{
    /* TODO */
    (void)voltage;
    (void)cells;
    return -1.0;
}

/* ★★ Вправа 2. PWM для ESC: 1000 мкс = 0 % газу, 2000 мкс = 100 % (тема 3, урок 5).
 * Поза межами — обмеж: менше 1000 -> 0 %, більше 2000 -> 100 %. */
double pwm_to_throttle_percent(int pulse_us)
{
    /* TODO */
    (void)pulse_us;
    return -1.0;
}

/* ★★★ Вправа 3. Кадр DShot — 16 бітів (тема 2, урок 10):
 *   біти 15..5 — газ (11 бітів, 0..2047; більше — обмеж до 2047), біт 4 — запит телеметрії,
 *   біти 3..0 — CRC = (value ^ (value >> 4) ^ (value >> 8)) & 0x0F, де value = (газ << 1) | T. */
uint16_t dshot_frame(uint16_t throttle, bool telemetry)
{
    /* TODO */
    (void)throttle;
    (void)telemetry;
    return 0;
}

/* ★★ Вправа 4. Струм з аналогового датчика (як ArduPilot з BATT_AMP_PERVLT):
 * напруга = adc * vref / (2^bits - 1); струм = напруга * amps_per_volt. bits <= 0 — 0. */
double current_from_adc(int adc, double vref, int bits, double amps_per_volt)
{
    /* TODO */
    (void)adc;
    (void)vref;
    (void)bits;
    (void)amps_per_volt;
    return -1.0;
}

/* ★★ Вправа 5. Параметр SERIALx_BAUD в ArduPilot — швидкість «у тисячах»:
 * 57600 -> 57, 115200 -> 115, 921600 -> 921 (тобто baud / 1000 з відкиданням дробу).
 * Підтримувані: 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600; інше — -1. */
int serial_baud_param(long baud)
{
    /* TODO */
    (void)baud;
    return 0;
}

/* ★★ Вправа 6. Чи вистачить BEC для Raspberry Pi 5? Потрібно: струм Pi (до 5 А під
 * навантаженням з периферією) + 20 % запасу <= номінал BEC. Будь-що <= 0 — false.
 * Саме тому Pi живимо від ОКРЕМОГО BEC 5 В 5 А, а не від 5 В польотного контролера. */
bool bec_ok(double load_a, double bec_rating_a)
{
    /* TODO */
    (void)load_a;
    (void)bec_rating_a;
    return true;
}

int main(void)
{
    check(cell_count(16.8) == 4, "1: 16.8 В -> 4S (X500)");
    check(cell_count(12.6) == 3, "1: 12.6 В -> 3S");
    check(cell_count(0) == 0, "1: 0 В -> 0");
    check(near(cell_voltage(14.8, 4), 3.7, 1e-9), "1: 14.8 В / 4 банки = 3.7 В");
    check(near(cell_voltage(14.8, 0), 0.0, 1e-9), "1: 0 банок -> 0");

    check(near(pwm_to_throttle_percent(1500), 50.0, 1e-9), "2: 1500 мкс -> 50 %");
    check(near(pwm_to_throttle_percent(900), 0.0, 1e-9), "2: 900 мкс -> 0 % (обмеження)");
    check(near(pwm_to_throttle_percent(2100), 100.0, 1e-9), "2: 2100 мкс -> 100 %");

    check(dshot_frame(1046, false) == 0x82C6, "3: газ 1046 без телеметрії -> 0x82C6");
    check(dshot_frame(1046, true) == 0x82D7, "3: газ 1046 з телеметрією -> 0x82D7");
    check(dshot_frame(5000, false) == dshot_frame(2047, false), "3: газ 5000 обмежено до 2047");

    check(near(current_from_adc(2048, 3.3, 12, 17.0), 28.06, 0.01), "4: АЦП 2048/4095, 3.3 В, 17 А/В -> 28.06 А");
    check(near(current_from_adc(100, 3.3, 0, 17.0), 0.0, 1e-9), "4: bits 0 -> 0");

    check(serial_baud_param(921600) == 921, "5: 921600 -> SERIAL2_BAUD = 921");
    check(serial_baud_param(57600) == 57, "5: 57600 -> 57 (SiK-модем)");
    check(serial_baud_param(1000000) == -1, "5: 1000000 — не з нашого списку");

    check(bec_ok(3.0, 5.0), "6: Pi 3 А від BEC 5 А — так");
    check(!bec_ok(4.5, 5.0), "6: 4.5 А + 20 % = 5.4 А > 5 А — ні");
    check(!bec_ok(3.0, 0.0), "6: BEC 0 А — ні");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
