/* Перевірка логіки пульта НА КОМП'ЮТЕРІ — без плати, без HAL.
 * Час, кнопки й АЦП «підробляємо» числами, тому кожен випадок повторюється точно.
 *
 * З папки firmware/:
 *   gcc -std=c11 -Wall -Wextra -Iinclude src/pult_logic.c test_pc/test_pult_logic.c -o test_pult_logic -lm
 *   ./test_pult_logic
 */
#include <math.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

#include "pult_logic.h"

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

/* Подати в кнопку послідовність сирих станів, по одному на мілісекунду. Скільки разів спрацювала? */
static int count_presses(Debouncer *b, const char *pattern, uint32_t *t)
{
    int presses = 0;
    for (const char *p = pattern; *p != '\0'; p++) {
        if (debounce_update(b, *p == '1', (*t)++)) {
            presses++;
        }
    }
    return presses;
}

static void test_debounce(void)
{
    Debouncer b;
    debounce_init(&b);
    uint32_t t = 1000;
    /* дребезг 8 мс, потім 40 мс стабільно натиснута */
    int presses = count_presses(&b, "10100110" "1111111111111111111111111111111111111111", &t);
    check(presses == 1, "дребезг: одне натискання = одна подія");

    char hold[200];
    memset(hold, '1', sizeof(hold) - 1);
    hold[sizeof(hold) - 1] = '\0';
    check(count_presses(&b, hold, &t) == 0, "тримаємо кнопку — нових подій немає");

    check(count_presses(&b, "0101000000000000000000000000000000000000", &t) == 0,
          "відпускання (з дребезгом) — не натискання");
    check(count_presses(&b, "1111111111111111111111111111111111111111", &t) == 1, "друге натискання — знову подія");

    Debouncer s;
    debounce_init(&s);
    t = 5000;
    check(count_presses(&s, "1111111111" "0000000000000000000000000000000000000000", &t) == 0,
          "імпульс 10 мс (коротше DEBOUNCE_MS) — ігнорується");

    Debouncer w;
    debounce_init(&w);
    w.last_change_ms = 0xFFFFFFF0u;            /* за 16 мс до переповнення лічильника */
    t = 0xFFFFFFF0u;
    check(count_presses(&w, "1111111111111111111111111111111111111111", &t) == 1,
          "переповнення HAL_GetTick() не ламає дребезг");
}

static void test_knob(void)
{
    KnobFilter k;
    knob_init(&k, 0);
    check(knob_update(&k, 0) == MIN_ALT_M, "ручка в нулі = 5 м");

    knob_init(&k, ADC_MAX);
    check(knob_update(&k, ADC_MAX) == MAX_ALT_M, "ручка в максимумі = 50 м");

    knob_init(&k, 2048);
    int middle = knob_update(&k, 2048);
    check(middle == 28 || middle == 27, "ручка посередині ~ 27-28 м");

    /* Шум +-10 одиниць АЦП не має міняти ціль. */
    bool stable = true;
    for (int i = 0; i < 100; i++) {
        uint16_t noisy = (uint16_t)(2048 + (i % 2 == 0 ? 10 : -10));
        if (knob_update(&k, noisy) != middle) {
            stable = false;
        }
    }
    check(stable, "шум АЦП не міняє ціль (середнє + гістерезис)");

    /* Різкий поворот до максимуму: за 8 вимірів середнє доходить до кінця. */
    int alt = 0;
    for (int i = 0; i < POT_SAMPLES; i++) {
        alt = knob_update(&k, ADC_MAX);
    }
    check(alt == MAX_ALT_M, "після 8 вимірів середнє дійшло до 50 м");

    knob_init(&k, 5000);
    check(knob_update(&k, 5000) == MAX_ALT_M, "значення більше ADC_MAX обрізається");
}

static void test_lines(void)
{
    LineAssembler a;
    line_init(&a);
    const char *input = "TLM 1";
    bool done = false;
    for (const char *p = input; *p; p++) {
        done = line_feed(&a, *p) || done;
    }
    check(!done, "без '\\n' рядок ще не готовий");
    const char *rest = "2.5 64 1 Guided\r\n";
    for (const char *p = rest; *p; p++) {
        done = line_feed(&a, *p);
    }
    check(done && strcmp(a.buf, "TLM 12.5 64 1 Guided") == 0, "рядок з двох шматків, \\r прибрано");

    line_init(&a);
    bool any = false;
    for (int i = 0; i < 100; i++) {
        any = line_feed(&a, 'x') || any;
    }
    any = line_feed(&a, '\n') || any;
    check(!any, "задовгий рядок викидається");
    const char *next = "MSG ok\n";
    for (const char *p = next; *p; p++) {
        done = line_feed(&a, *p);
    }
    check(done && strcmp(a.buf, "MSG ok") == 0, "після сміття наступний рядок читається");
}

static void test_tlm(void)
{
    DroneView v;
    drone_view_init(&v);
    check(!link_ok(&v, 100), "до першого TLM зв'язку немає");

    check(pult_handle_line(&v, "TLM 24.9 81 1 Guided", 1000), "TLM розібрано");
    check(fabsf(v.alt_m - 24.9f) < 0.01f && v.battery == 81 && v.armed && strcmp(v.mode, "Guided") == 0,
          "TLM: висота 24.9, заряд 81, ARMED, Guided");
    check(link_ok(&v, 3999), "через 2.999 с після TLM зв'язок ще є");
    check(!link_ok(&v, 4000), "через 3 с без TLM — NO LINK");

    check(!pult_handle_line(&v, "TLM abc", 5000), "TLM abc — битий, ігнорується");
    check(!pult_handle_line(&v, "TLM 1 2", 5000), "TLM 1 2 — неповний, ігнорується");
    check(fabsf(v.alt_m - 24.9f) < 0.01f && v.battery == 81, "битий рядок не зіпсував старі дані");

    check(pult_handle_line(&v, "TLM -0.2 -1 0 Stabilize", 6000) && v.battery == -1 && !v.armed,
          "TLM з невідомим зарядом (-1) і disarm");

    check(pult_handle_line(&v, "MSG This message is much longer than display", 6000) &&
              strlen(v.message) == 21,
          "MSG обрізається до 21 символу");
    check(!pult_handle_line(&v, "HELLO", 6000), "невідомий рядок ігнорується");
}

static void test_leds(void)
{
    DroneView v;
    drone_view_init(&v);
    check(red_led_on(&v, 150) && !red_led_on(&v, 250), "немає зв'язку: червоний блимає кожні 100 мс");
    check(!green_led_on(&v, 150), "немає зв'язку: зелений не світить");

    pult_handle_line(&v, "TLM 10.0 25 1 Guided", 1000);
    check(green_led_on(&v, 1100), "ARMED і зв'язок є: зелений світить");
    check(red_led_on(&v, 1500) && !red_led_on(&v, 2000), "мало заряду: червоний блимає кожні 500 мс");

    pult_handle_line(&v, "TLM 10.0 90 0 Guided", 3000);
    check(!red_led_on(&v, 3500) && !green_led_on(&v, 3500), "заряд добрий, disarm: обидва не світять");
}

static void test_format(void)
{
    char buf[16];
    format_tenths(buf, sizeof(buf), 12.46f);
    check(strcmp(buf, "12.5") == 0, "format_tenths(12.46) = 12.5");
    format_tenths(buf, sizeof(buf), 0.0f);
    check(strcmp(buf, "0.0") == 0, "format_tenths(0) = 0.0");
    format_tenths(buf, sizeof(buf), -0.3f);
    check(strcmp(buf, "-0.3") == 0, "format_tenths(-0.3) = -0.3");
}

int main(void)
{
    test_debounce();
    test_knob();
    test_lines();
    test_tlm();
    test_leds();
    test_format();

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
