/* telemetry.c - реалізація функцій з telemetry.h. РОЗВ'ЯЗОК (для викладача). */
#include "telemetry.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Вправа 1 (★) */
uint8_t checksum(const char *text)
{
    uint8_t sum = 0;
    for (size_t i = 0; text[i] != '\0'; i++) {
        sum ^= (uint8_t)text[i];
    }
    return sum;
}

/* Вправа 2 (★★) */
bool format_frame(const TelemetryFrame *frame, char *buf, size_t buf_size)
{
    if (buf_size == 0) {
        return false;
    }
    int n = snprintf(buf, buf_size, "ALT=%.1f;BAT=%d;GPS=%d",
                     frame->altitude, frame->battery, frame->gps_fix ? 1 : 0);
    return n >= 0 && (size_t)n < buf_size;
}

/* Вправа 3 (★) */
bool is_frame_valid(const TelemetryFrame *frame)
{
    return frame->altitude >= -50.0 && frame->altitude <= 1000.0 &&
           frame->battery >= 0 && frame->battery <= 100;
}

/* Вправа 4 (★★★) */
bool parse_frame(const char *line, TelemetryFrame *out)
{
    if (strncmp(line, "ALT=", 4) != 0) {
        return false;
    }
    const char *p = line + 4;
    char *end = NULL;
    double alt = strtod(p, &end);
    if (end == p || strncmp(end, ";BAT=", 5) != 0) {
        return false;
    }
    p = end + 5;
    long bat = strtol(p, &end, 10);
    if (end == p || strncmp(end, ";GPS=", 5) != 0) {
        return false;
    }
    p = end + 5;
    if ((p[0] != '0' && p[0] != '1') || p[1] != '\0') {
        return false;
    }
    out->altitude = alt;
    out->battery = (int)bat;
    out->gps_fix = (p[0] == '1');
    return true;
}
