/* telemetry.h - формат текстового кадру телеметрії.
   Кадр виглядає так:  ALT=120.5;BAT=87;GPS=1 */
#ifndef TELEMETRY_H
#define TELEMETRY_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct {
    double altitude;   /* висота, м */
    int battery;       /* заряд, % */
    bool gps_fix;      /* чи є GPS fix */
} TelemetryFrame;

/* Контрольна сума: XOR усіх байтів рядка (як у протоколі NMEA для GPS).
   checksum("") == 0, checksum("A") == 65. */
uint8_t checksum(const char *text);

/* Записати кадр у buf розміром buf_size як "ALT=120.5;BAT=87;GPS=1".
   Висота - рівно 1 знак після коми, GPS - 1 або 0.
   Повертає true, якщо рядок повністю влізув; false - якщо буфер замалий
   (тоді в buf обрізаний, але завжди завершений '\0' рядок). */
bool format_frame(const TelemetryFrame *frame, char *buf, size_t buf_size);

/* Правдоподібність кадру: altitude від -50 до 1000 м, battery від 0 до 100 (межі включно). */
bool is_frame_valid(const TelemetryFrame *frame);

/* Розібрати рядок формату format_frame назад у кадр.
   Повертає true і заповнює *out, якщо формат правильний; інакше false і *out не змінюється. */
bool parse_frame(const char *line, TelemetryFrame *out);

#endif /* TELEMETRY_H */
