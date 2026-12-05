/*
 * Тема 3, урок 4. Вправи: рівні GPIO, блимання, підрахунок натискань з усуненням дребезгу.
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

/* Рівні піна — як GPIO_PinState у HAL */
typedef enum { PIN_RESET = 0, PIN_SET = 1 } PinState;

/* Вправа 1 (★): кнопка підключена до GND з підтяжкою (GPIO_PULLUP), тож натиснута = PIN_RESET (LOW).
   Поверни true, якщо кнопка натиснута. */
static bool is_pressed_active_low(PinState level)
{
    return level == PIN_RESET;
}

/* Вправа 2 (★★): світлодіод блимає з періодом period_ms: перша половина періоду — горить (PIN_SET),
   друга — ні. Який рівень має бути в момент t_ms (від початку)? period_ms == 0 -> PIN_RESET.
   Так можна блимати без HAL_Delay: HAL_GPIO_WritePin(LED_PORT, LED_PIN, blink_level(HAL_GetTick(), 1000)). */
static PinState blink_level(uint32_t t_ms, uint32_t period_ms)
{
    if (period_ms == 0U) {
        return PIN_RESET;
    }
    return (t_ms % period_ms) < period_ms / 2U ? PIN_SET : PIN_RESET;
}

/* Вправа 3 (★★): порахувати натискання БЕЗ фільтра: кількість переходів PIN_SET -> PIN_RESET
   у послідовності рівнів levels[0..n-1]. Так рахує наївний код — і помиляється через дребезг. */
static int count_raw_presses(const PinState *levels, size_t n)
{
    int presses = 0;
    for (size_t i = 1; i < n; i++) {
        if (levels[i - 1] == PIN_SET && levels[i] == PIN_RESET) {
            presses++;
        }
    }
    return presses;
}

typedef struct {
    uint32_t time_ms;
    PinState level;
} Sample;

/* Вправа 4 (★★★): порахувати натискання З усуненням дребезгу (логіка Debouncer з main.c).
     stable = PIN_SET, last_raw = PIN_SET, last_change = 0 (до першого відліку кнопка відпущена).
     Для кожного відліку s:
       якщо s.level != last_raw -> last_raw = s.level, last_change = s.time_ms;
       якщо s.time_ms - last_change >= debounce_ms і s.level != stable -> stable = s.level;
            якщо новий stable == PIN_RESET — це одне натискання. */
static int count_debounced_presses(const Sample *samples, size_t n, uint32_t debounce_ms)
{
    PinState stable = PIN_SET;
    PinState last_raw = PIN_SET;
    uint32_t last_change = 0;
    int presses = 0;
    for (size_t i = 0; i < n; i++) {
        if (samples[i].level != last_raw) {
            last_raw = samples[i].level;
            last_change = samples[i].time_ms;
        }
        if (samples[i].time_ms - last_change >= debounce_ms && samples[i].level != stable) {
            stable = samples[i].level;
            if (stable == PIN_RESET) {
                presses++;
            }
        }
    }
    return presses;
}

/* Помічник для тестів: рядок "1100..." -> відліки раз на 1 мс. Повертає кількість. */
static size_t from_string(const char *s, Sample *out, size_t max)
{
    size_t n = 0;
    for (; s[n] != '\0' && n < max; n++) {
        out[n].time_ms = (uint32_t)n;
        out[n].level = (s[n] == '1') ? PIN_SET : PIN_RESET;
    }
    return n;
}

int main(void)
{
    check(is_pressed_active_low(PIN_RESET), "1: LOW = натиснута");
    check(!is_pressed_active_low(PIN_SET), "1: HIGH = відпущена");

    check(blink_level(0, 1000) == PIN_SET, "2: t=0 -> SET");
    check(blink_level(499, 1000) == PIN_SET, "2: t=499 -> SET");
    check(blink_level(500, 1000) == PIN_RESET, "2: t=500 -> RESET");
    check(blink_level(1250, 1000) == PIN_SET, "2: t=1250 -> знову SET");
    check(blink_level(123, 0) == PIN_RESET, "2: період 0 -> RESET");

    /* Одне натискання, але контакт «скаче» на початку і в кінці */
    const char *bouncy = "1111" "0101100000000000000000000000000000000000" "1010011111111111111111111111111111111";
    const PinState two[] = {1, 1, 0, 0, 1, 1, 0, 1};
    const PinState held[] = {0, 0, 0};
    check(count_raw_presses(two, 8) == 2, "3: два чисті натискання");
    check(count_raw_presses(NULL, 0) == 0, "3: порожньо -> 0");
    check(count_raw_presses(held, 3) == 0, "3: затиснута з самого початку — переходу немає");
    PinState levels[128];
    size_t nb = strlen(bouncy);
    for (size_t i = 0; i < nb; i++) {
        levels[i] = bouncy[i] == '1' ? PIN_SET : PIN_RESET;
    }
    check(count_raw_presses(levels, nb) == 5, "3: дребезг дає 5 «натискань» замість 1");

    Sample s[160];
    size_t n = from_string(bouncy, s, 160);
    check(count_debounced_presses(s, n, 20) == 1, "4: з фільтром 20 мс — рівно 1 натискання");
    check(count_debounced_presses(NULL, 0, 20) == 0, "4: порожньо -> 0");
    n = from_string("1111000000000011111111111111", s, 160);
    check(count_debounced_presses(s, n, 20) == 0, "4: імпульс 10 мс коротший за фільтр — це завада");
    char two_presses[130];
    memset(two_presses, '1', 125);
    memset(two_presses + 5, '0', 30);
    memset(two_presses + 65, '0', 30);
    two_presses[125] = '\0';
    n = from_string(two_presses, s, 160);
    check(count_debounced_presses(s, n, 20) == 2, "4: два справжні натискання");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
