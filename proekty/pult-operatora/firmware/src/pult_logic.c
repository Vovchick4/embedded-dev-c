#include "pult_logic.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* ===================================================================== 1. Кнопки */

void debounce_init(Debouncer *b)
{
    b->stable_pressed = false;
    b->last_raw = false;
    b->last_change_ms = 0;
}

/* Механічна кнопка при натисканні «дзеленчить»: кілька мілісекунд контакт
 * замикається-розмикається. Без захисту одне натискання = 3–10 натискань.
 * Рішення: приймаємо новий стан, тільки якщо він тримається DEBOUNCE_MS. */
bool debounce_update(Debouncer *b, bool raw_pressed, uint32_t now_ms)
{
    if (raw_pressed != b->last_raw) {          /* сирий стан змінився — запускаємо «таймер» */
        b->last_raw = raw_pressed;
        b->last_change_ms = now_ms;
    }
    /* now_ms - last_change_ms працює правильно навіть тоді, коли лічильник часу
     * переповниться (через 49 днів): беззнакове віднімання «загортається». */
    if (now_ms - b->last_change_ms >= DEBOUNCE_MS && raw_pressed != b->stable_pressed) {
        b->stable_pressed = raw_pressed;       /* стан стабільний — приймаємо */
        return raw_pressed;                    /* true тільки для «натиснули», не для «відпустили» */
    }
    return false;
}

/* ===================================================================== 2. Ручка */

void knob_init(KnobFilter *k, uint16_t first_raw)
{
    if (first_raw > ADC_MAX) {
        first_raw = ADC_MAX;
    }
    for (int i = 0; i < POT_SAMPLES; i++) {
        k->samples[i] = first_raw;
    }
    k->index = 0;
    k->sum = (uint32_t)first_raw * POT_SAMPLES;
    k->target_m = -1;
}

/* АЦП трохи «шумить»: навіть нерухома ручка дає 2047, 2052, 2040...
 * Згладжуємо кільцевим буфером на POT_SAMPLES останніх вимірів (тема 2!). */
int knob_update(KnobFilter *k, uint16_t raw)
{
    if (raw > ADC_MAX) {
        raw = ADC_MAX;
    }
    k->sum -= k->samples[k->index];            /* викидаємо найстаріше значення */
    k->samples[k->index] = raw;                /* кладемо нове на його місце */
    k->sum += raw;
    k->index = (k->index + 1) % POT_SAMPLES;

    float average = (float)k->sum / POT_SAMPLES;
    float alt = MIN_ALT_M + average * (MAX_ALT_M - MIN_ALT_M) / (float)ADC_MAX;

    /* Гістерезис: якщо ручка стоїть рівно «між» 24 і 25 м, значення без нього
     * стрибало б 24-25-24-25... Міняємо ціль, тільки коли відійшли далі ніж на 0.7 м. */
    if (k->target_m < 0 || fabsf(alt - (float)k->target_m) > KNOB_HYSTERESIS_M) {
        k->target_m = (int)lroundf(alt);
    }
    return k->target_m;
}

/* ===================================================================== 3. Рядки */

void line_init(LineAssembler *a)
{
    a->len = 0;
    a->buf[0] = '\0';
    a->discarding = false;
}

/* Символи приходять по одному. Складаємо їх у буфер, поки не прийде '\n'.
 * Буфер фіксованого розміру — ніякої динамічної пам'яті. */
bool line_feed(LineAssembler *a, char c)
{
    if (c == '\r') {
        return false;
    }
    if (c == '\n') {
        a->buf[a->len] = '\0';
        bool complete = a->len > 0 && !a->discarding;   /* порожній і задовгий нам не цікаві */
        a->len = 0;
        a->discarding = false;
        return complete;
    }
    if (a->discarding) {
        return false;
    }
    if (a->len < LINE_MAX - 1) {
        a->buf[a->len++] = c;
    } else {
        a->len = 0;                            /* рядок задовгий — це сміття: */
        a->discarding = true;                  /* викидаємо все до кінця рядка */
    }
    return false;
}

void drone_view_init(DroneView *v)
{
    v->alt_m = 0.0f;
    v->battery = -1;
    v->armed = false;
    strcpy(v->mode, "?");
    v->message[0] = '\0';
    v->last_tlm_ms = 0;
    v->got_tlm = false;
}

/* Пропустити пробіли. */
static const char *skip_spaces(const char *p)
{
    while (*p == ' ') {
        p++;
    }
    return p;
}

bool pult_handle_line(DroneView *v, const char *line, uint32_t now_ms)
{
    if (strncmp(line, "TLM ", 4) == 0) {
        /* Розбираємо "24.9 81 1 Guided" по черзі.
         * strtof / strtol читають число з початку рядка і кажуть (через end),
         * де воно закінчилось. Якщо end == p — числа там не було, рядок битий.
         * (sscanf("%f") тут не підходить: у компактній бібліотеці мікроконтролера
         *  newlib-nano він за замовчуванням НЕ вміє читати дробові числа.) */
        const char *p = line + 4;
        char *end;
        float alt = strtof(p, &end);
        if (end == p) {
            return false;
        }
        p = end;
        long battery = strtol(p, &end, 10);
        if (end == p) {
            return false;
        }
        p = end;
        long armed = strtol(p, &end, 10);
        if (end == p) {
            return false;
        }
        p = skip_spaces(end);
        if (*p == '\0') {
            return false;                      /* немає назви режиму */
        }

        /* Усе прочитали — тільки тепер міняємо стан (битий рядок не зіпсує половину даних). */
        v->alt_m = alt;
        v->battery = (int)battery;
        v->armed = armed != 0;
        size_t i = 0;
        while (p[i] != '\0' && p[i] != ' ' && i < sizeof(v->mode) - 1) {
            v->mode[i] = p[i];
            i++;
        }
        v->mode[i] = '\0';
        v->last_tlm_ms = now_ms;
        v->got_tlm = true;
        return true;
    }
    if (strncmp(line, "MSG ", 4) == 0) {
        strncpy(v->message, line + 4, sizeof(v->message) - 1);
        v->message[sizeof(v->message) - 1] = '\0';   /* strncpy не завжди ставить '\0' сам */
        return true;
    }
    return false;                              /* невідомі рядки просто ігноруємо */
}

bool link_ok(const DroneView *v, uint32_t now_ms)
{
    return v->got_tlm && now_ms - v->last_tlm_ms < LINK_TIMEOUT_MS;
}

/* ===================================================================== 4. Світлодіоди */

bool green_led_on(const DroneView *v, uint32_t now_ms)
{
    return link_ok(v, now_ms) && v->armed;
}

bool red_led_on(const DroneView *v, uint32_t now_ms)
{
    if (!link_ok(v, now_ms)) {
        return (now_ms / 100) % 2 == 1;        /* швидко: 5 разів на секунду */
    }
    if (v->battery >= 0 && v->battery < LOW_BATTERY) {
        return (now_ms / 500) % 2 == 1;        /* повільно: раз на секунду */
    }
    return false;
}

void format_tenths(char *out, size_t size, float value)
{
    long tenths = lroundf(value * 10.0f);      /* 12.46 -> 125 */
    const char *sign = tenths < 0 ? "-" : "";
    if (tenths < 0) {
        tenths = -tenths;
    }
    snprintf(out, size, "%s%ld.%ld", sign, tenths / 10, tenths % 10);
}
