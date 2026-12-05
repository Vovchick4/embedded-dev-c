/* telemetry.c - реалізація функцій з telemetry.h. ТУТ ТВОЇ ВПРАВИ 1-4. */
#include "telemetry.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Вправа 1 (★): XOR усіх байтів рядка. Оператор XOR у C - це ^, наприклад sum ^= c;
   Байт рядка бери як (uint8_t)text[i]. */
uint8_t checksum(const char *text)
{
    /* TODO */
    (void)text;
    return 255;
}

/* Вправа 2 (★★): "ALT=120.5;BAT=87;GPS=1".
   Підказка: snprintf(buf, buf_size, "ALT=%.1f;BAT=%d;GPS=%d", ...) повертає, скільки
   символів ХОТІВ записати. Якщо це число >= buf_size - рядок не влізув. */
bool format_frame(const TelemetryFrame *frame, char *buf, size_t buf_size)
{
    /* TODO */
    (void)frame;
    if (buf_size > 0) {
        buf[0] = '\0';
    }
    return false;
}

/* Вправа 3 (★): перевірка меж. */
bool is_frame_valid(const TelemetryFrame *frame)
{
    /* TODO */
    (void)frame;
    return false;
}

/* Вправа 4 (★★★): розбір "ALT=120.5;BAT=87;GPS=1".
   Підказки:
   - strncmp(line, "ALT=", 4) == 0 - рядок починається з "ALT=";
   - double alt = strtod(line + 4, &end); після числа *end має бути ';'
     і далі "BAT=" (знову strncmp);
   - long bat = strtol(..., &end, 10); після числа - ";GPS=";
   - GPS - рівно один символ '0' або '1', і одразу після нього '\0';
   - якщо strtod/strtol не прочитали жодної цифри, end дорівнює початку числа;
   - *out заповнюй ТІЛЬКИ в самому кінці, коли все перевірено. */
bool parse_frame(const char *line, TelemetryFrame *out)
{
    /* TODO */
    (void)line;
    (void)out;
    return false;
}
