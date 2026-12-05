/*
 * Тема 3, урок 13. Вправи: тайм-аут IWDG, причина скидання, стан датчика, логування.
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

/* Вправа 1 (★★): тайм-аут незалежного watchdog (IWDG) STM32 у мілісекундах.
   IWDG рахує від LSI ~32 кГц: тайм-аут = (reload + 1) * prescaler / 32000 с.
   prescaler (IWDG_PRESCALER_x) — 4, 8, 16, 32, 64, 128, 256; інше -> 0. */
static double iwdg_timeout_ms(uint32_t prescaler, uint32_t reload)
{
    if (prescaler < 4U || prescaler > 256U || (prescaler & (prescaler - 1U)) != 0U) {
        return 0.0;
    }
    return (reload + 1.0) * prescaler / 32.0;
}

/* Вправа 2 (★★★): підібрати НАЙМЕНШИЙ дільник (4, 8, ... 256), при якому потрібний тайм-аут
   влазить у reload <= 4095: reload = timeout_ms * 32 / prescaler - 1 (цілочисельно, у uint64_t).
   Заповни *prescaler і *reload, поверни true. Якщо timeout_ms == 0 або не влазить навіть з 256 — false.
   (Саме ці два числа ми записуємо в hiwdg.Init.Prescaler і hiwdg.Init.Reload.) */
static bool choose_iwdg(uint32_t timeout_ms, uint32_t *prescaler, uint32_t *reload)
{
    if (timeout_ms == 0U) {
        return false;
    }
    for (uint32_t d = 4U; d <= 256U; d *= 2U) {
        uint64_t ticks = (uint64_t)timeout_ms * 32U / d;
        uint64_t r = ticks > 0U ? ticks - 1U : 0U;
        if (r <= 4095U) {
            *prescaler = d;
            *reload = (uint32_t)r;
            return true;
        }
    }
    return false;
}

/* Вправа 3 (★★): причина скидання з регістра RCC->CSR (саме його читає __HAL_RCC_GET_FLAG).
   Біти: 31 LPWRRSTF, 30 WWDGRSTF, 29 IWDGRSTF, 28 SFTRSTF, 27 PORRSTF, 26 PINRSTF, 25 BORRSTF.
   Поверни найважливішу причину в такому порядку перевірки: "IWDG", "WWDG", "SOFTWARE", "LOWPOWER",
   "POWER_ON" (PORRSTF або BORRSTF), "PIN"; якщо жодного біта — "UNKNOWN".
   Порядок важливий: при будь-якому скиданні від watchdog чи програми теж встановлюється PINRSTF. */
static const char *reset_cause(uint32_t csr)
{
    if (csr & (1UL << 29)) {
        return "IWDG";
    }
    if (csr & (1UL << 30)) {
        return "WWDG";
    }
    if (csr & (1UL << 28)) {
        return "SOFTWARE";
    }
    if (csr & (1UL << 31)) {
        return "LOWPOWER";
    }
    if (csr & ((1UL << 27) | (1UL << 25))) {
        return "POWER_ON";
    }
    if (csr & (1UL << 26)) {
        return "PIN";
    }
    return "UNKNOWN";
}

/* Вправа 4 (★): перевірка правдоподібності показів барометра: від 30000 до 110000 Па (не включно) */
static bool pressure_plausible(double pa)
{
    return pa > 30000.0 && pa < 110000.0;
}

/* Вправа 5 (★★): стан датчика за результатами читань.
   health_update(h, read_ok): якщо read_ok — fails = 0, стан OK. Якщо ні — fails++, стан DEGRADED,
   а коли fails >= fail_limit — FAILED. Поверни новий стан. */
typedef enum { SENSOR_OK, SENSOR_DEGRADED, SENSOR_FAILED } SensorState;
typedef struct {
    int fail_limit;
    int fails;
    SensorState state;
} SensorHealth;

static SensorState health_update(SensorHealth *h, bool read_ok)
{
    if (read_ok) {
        h->fails = 0;
        h->state = SENSOR_OK;
    } else {
        h->fails++;
        h->state = h->fails >= h->fail_limit ? SENSOR_FAILED : SENSOR_DEGRADED;
    }
    return h->state;
}

/* Вправа 6 (★): рівні логу 0 DEBUG, 1 INFO, 2 WARN, 3 ERROR. Чи друкувати повідомлення рівня level,
   якщо поріг threshold? (друкуємо все, що не нижче порога) */
static bool should_log(int level, int threshold)
{
    return level >= threshold;
}

/* Вправа 7 (★★): рядок логу у форматі "[    12.345] WARN: текст" — секунди шириною 6 символів,
   крапка, мілісекунди 3 цифри з нулями ("%6lu.%03lu"). Невідомий рівень — "?". */
static void format_log(int level, uint32_t ms, const char *text, char *out, size_t size)
{
    static const char *const names[] = {"DEBUG", "INFO", "WARN", "ERROR"};
    const char *name = (level >= 0 && level <= 3) ? names[level] : "?";
    snprintf(out, size, "[%6lu.%03lu] %s: %s", (unsigned long)(ms / 1000U), (unsigned long)(ms % 1000U), name, text);
}

int main(void)
{
    check(near(iwdg_timeout_ms(32, 3999), 4000.0, 1e-9), "1: дільник 32, reload 3999 -> 4 с");
    check(near(iwdg_timeout_ms(64, 1999), 4000.0, 1e-9), "1: як у main.c уроку: дільник 64, reload 2000-1");
    check(near(iwdg_timeout_ms(4, 0), 0.125, 1e-9), "1: мінімум 0.125 мс");
    check(near(iwdg_timeout_ms(256, 4095), 32768.0, 1e-9), "1: максимум ~32.8 с");
    check(iwdg_timeout_ms(0, 100) == 0.0 && iwdg_timeout_ms(12, 100) == 0.0, "1: неправильний дільник -> 0");

    uint32_t d = 0;
    uint32_t r = 0;
    check(choose_iwdg(4000, &d, &r) && d == 32 && r == 3999, "2: 4 с -> дільник 32, reload 3999");
    check(choose_iwdg(100, &d, &r) && d == 4 && r == 799, "2: 100 мс -> дільник 4");
    check(choose_iwdg(32768, &d, &r) && d == 256 && r == 4095, "2: 32.768 с — рівно максимум");
    check(!choose_iwdg(40000, &d, &r), "2: 40 с — забагато -> false");
    check(!choose_iwdg(0, &d, &r), "2: 0 -> false");

    check(strcmp(reset_cause(0x24000000UL), "IWDG") == 0, "3: IWDGRSTF + PINRSTF -> IWDG");
    check(strcmp(reset_cause(0x0C000000UL), "POWER_ON") == 0, "3: PORRSTF + PINRSTF -> увімкнення живлення");
    check(strcmp(reset_cause(0x04000000UL), "PIN") == 0, "3: лише PINRSTF -> кнопка RESET");
    check(strcmp(reset_cause(0x14000000UL), "SOFTWARE") == 0, "3: SFTRSTF -> NVIC_SystemReset");
    check(strcmp(reset_cause(0), "UNKNOWN") == 0, "3: прапорці вже скинуті -> UNKNOWN");

    check(pressure_plausible(101325.0), "4: нормальний тиск");
    check(!pressure_plausible(0.0), "4: 0 Па — датчик відвалився");
    check(!pressure_plausible(1.0e6), "4: 1 МПа — сміття з шини");

    SensorHealth h = {3, 0, SENSOR_OK};
    check(health_update(&h, true) == SENSOR_OK, "5: добре читання -> OK");
    check(health_update(&h, false) == SENSOR_DEGRADED, "5: 1 збій -> DEGRADED");
    check(health_update(&h, false) == SENSOR_DEGRADED, "5: 2 збої -> DEGRADED");
    check(health_update(&h, false) == SENSOR_FAILED, "5: 3 збої поспіль -> FAILED");
    check(health_update(&h, true) == SENSOR_OK && h.fails == 0, "5: відновився -> OK, лічильник скинуто");
    check(health_update(&h, false) == SENSOR_DEGRADED, "5: після відновлення лічимо заново");

    check(should_log(3, 1) && should_log(1, 1), "6: ERROR і INFO при порозі INFO");
    check(!should_log(0, 1), "6: DEBUG при порозі INFO — ні");

    char line[64];
    format_log(2, 12345, "GPS lost", line, sizeof line);
    check(strcmp(line, "[    12.345] WARN: GPS lost") == 0, "7: WARN");
    format_log(3, 7, "x", line, sizeof line);
    check(strcmp(line, "[     0.007] ERROR: x") == 0, "7: мілісекунди з нулями");
    format_log(9, 0, "y", line, sizeof line);
    check(strcmp(line, "[     0.000] ?: y") == 0, "7: невідомий рівень");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
