/*
 * Тема 3, урок 3. Вправи: platformio.ini, тактування PLL, швидкість UART, час роботи.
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

/* Вправа 1 (★★): розібрати рядок platformio.ini виду "board = nucleo_f446re".
   Якщо рядок має вигляд <ключ> = <значення> і ключ дорівнює key — скопіюй значення без пробілів
   по краях у out (розмір out_size, завжди з '\0') і поверни true.
   Інакше (інший ключ, коментар ';', секція [env:...], немає '=') — out = "" і false. */
static bool ini_value(const char *line, const char *key, char *out, size_t out_size)
{
    if (out_size > 0) {
        out[0] = '\0';
    }
    const char *eq = strchr(line, '=');
    if (eq == NULL) {
        return false;
    }
    const char *ks = line;
    while (*ks == ' ' || *ks == '\t') {
        ks++;
    }
    const char *ke = eq;
    while (ke > ks && (ke[-1] == ' ' || ke[-1] == '\t')) {
        ke--;
    }
    size_t klen = (size_t)(ke - ks);
    if (klen != strlen(key) || strncmp(ks, key, klen) != 0) {
        return false;
    }
    const char *vs = eq + 1;
    while (*vs == ' ' || *vs == '\t') {
        vs++;
    }
    const char *ve = vs + strlen(vs);
    while (ve > vs && (ve[-1] == ' ' || ve[-1] == '\t' || ve[-1] == '\r' || ve[-1] == '\n')) {
        ve--;
    }
    size_t vlen = (size_t)(ve - vs);
    if (vlen + 1 > out_size) {
        return false;
    }
    memcpy(out, vs, vlen);
    out[vlen] = '\0';
    return true;
}

/* Вправа 2 (★★): частота SYSCLK з PLL STM32F4 (як у SystemClock_Config):
     f_vco_in = f_in / M,  f_vco = f_vco_in * N,  SYSCLK = f_vco / P.
   Обмеження F446 (даташит): f_vco_in 1..2 МГц, f_vco 100..432 МГц, P лише 2, 4, 6 або 8,
   SYSCLK не більше 180 МГц, M 2..63, N 50..432. Якщо щось порушено — поверни 0. */
static uint32_t pll_sysclk_hz(uint32_t f_in_hz, uint32_t m, uint32_t n, uint32_t p)
{
    if (m < 2U || m > 63U || n < 50U || n > 432U || (p != 2U && p != 4U && p != 6U && p != 8U)) {
        return 0;
    }
    uint32_t vco_in = f_in_hz / m;
    if (vco_in < 1000000U || vco_in > 2000000U) {
        return 0;
    }
    uint64_t vco = (uint64_t)vco_in * n;
    if (vco < 100000000ULL || vco > 432000000ULL) {
        return 0;
    }
    uint32_t sysclk = (uint32_t)(vco / p);
    return sysclk <= 180000000U ? sysclk : 0U;
}

/* Вправа 3 (★): UART 8N1 передає кожен байт як 10 бітів (старт + 8 даних + стоп).
   Скільки байтів за секунду при швидкості baud? */
static uint32_t bytes_per_second(uint32_t baud)
{
    return baud / 10U;
}

/* Вправа 4 (★★): скільки мікросекунд займе передача length символів на швидкості baud
   (ціле, відкидаючи дріб). Якщо baud == 0 — поверни 0. Стільки «висить» HAL_UART_Transmit. */
static uint32_t send_time_us(uint32_t length, uint32_t baud)
{
    if (baud == 0U) {
        return 0;
    }
    return (uint32_t)((uint64_t)length * 10U * 1000000U / baud);
}

/* Вправа 5 (★★★): перетворити HAL_GetTick() (мілісекунди) на рядок "гг:хх:сс" у buf
   (години можуть бути > 24, тоді більше двох цифр не обрізай). snprintf з "%02lu". */
static void uptime_text(uint32_t ms, char *buf, size_t size)
{
    unsigned long s = ms / 1000UL;
    snprintf(buf, size, "%02lu:%02lu:%02lu", s / 3600UL, (s / 60UL) % 60UL, s % 60UL);
}

int main(void)
{
    char v[32];
    check(ini_value("board = nucleo_f446re", "board", v, sizeof v) && strcmp(v, "nucleo_f446re") == 0, "1: board");
    check(ini_value("  monitor_speed=115200  ", "monitor_speed", v, sizeof v) && strcmp(v, "115200") == 0,
          "1: без пробілів навколо '='");
    check(ini_value("framework = stm32cube", "framework", v, sizeof v) && strcmp(v, "stm32cube") == 0,
          "1: framework");
    check(!ini_value("framework = stm32cube", "board", v, sizeof v) && v[0] == '\0', "1: інший ключ -> \"\"");
    check(!ini_value("; board = uno", "board", v, sizeof v), "1: коментар -> false");
    check(!ini_value("[env:nucleo_f446re]", "board", v, sizeof v), "1: секція без '=' -> false");

    check(pll_sysclk_hz(16000000, 8, 168, 4) == 84000000U, "2: HSI 16 МГц, M8 N168 P4 = 84 МГц (наш варіант)");
    check(pll_sysclk_hz(16000000, 8, 180, 2) == 180000000U, "2: M8 N180 P2 = 180 МГц (максимум)");
    check(pll_sysclk_hz(16000000, 8, 216, 2) == 0, "2: 216 МГц — більше за 180 -> 0");
    check(pll_sysclk_hz(16000000, 4, 100, 4) == 0, "2: f_vco_in = 4 МГц — поза 1..2 МГц -> 0");
    check(pll_sysclk_hz(16000000, 16, 336, 3) == 0, "2: P = 3 не буває -> 0");
    check(pll_sysclk_hz(8000000, 4, 168, 4) == 84000000U, "2: від 8 МГц ST-LINK (HSE): M4 N168 P4");

    check(bytes_per_second(115200) == 11520, "3: 115200 бод = 11520 байт/с");
    check(bytes_per_second(9600) == 960, "3: 9600 бод (GPS) = 960 байт/с");

    check(send_time_us(50, 115200) == 4340, "4: 50 символів на 115200 ~ 4.3 мс");
    check(send_time_us(80, 9600) == 83333, "4: 80 символів на 9600 ~ 83 мс (це довго!)");
    check(send_time_us(10, 0) == 0, "4: baud 0 -> 0");

    char t[16];
    uptime_text(0, t, sizeof t);
    check(strcmp(t, "00:00:00") == 0, "5: 0 мс");
    uptime_text(3723000, t, sizeof t);
    check(strcmp(t, "01:02:03") == 0, "5: 1 год 2 хв 3 с");
    uptime_text(59999, t, sizeof t);
    check(strcmp(t, "00:00:59") == 0, "5: 59.999 с — ще 59 секунд");
    uptime_text(90000000UL, t, sizeof t);
    check(strcmp(t, "25:00:00") == 0, "5: 25 годин");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
