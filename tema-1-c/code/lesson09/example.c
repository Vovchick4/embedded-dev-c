/* Урок 9. Структури, enum, union і модуль battery (.h + .c).
   Збірка (два файли .c разом!):
   gcc -std=c11 -Wall -Wextra example.c battery.c -o example && ./example */
#include <stdint.h>
#include <stdio.h>

#include "battery.h"

/* enum: іменовані цілі константи */
typedef enum {
    MODE_STABILIZE,   /* 0 */
    MODE_LOITER,      /* 1 */
    MODE_RTL,         /* 2 */
    MODE_LAND         /* 3 */
} FlightMode;

/* struct: кілька значень різних типів під одним іменем */
typedef struct {
    double lat;   /* широта, градуси */
    double lon;   /* довгота, градуси */
} GeoPoint;

/* Вкладена структура: GeoPoint усередині Telemetry */
typedef struct {
    uint32_t time_ms;
    GeoPoint position;
    float altitude;
    FlightMode mode;
} Telemetry;

/* union: усі поля лежать в ОДНИХ і тих самих байтах */
typedef union {
    float value;
    uint8_t bytes[4];
} FloatBytes;

static const char *mode_name(FlightMode mode)
{
    switch (mode) {
    case MODE_STABILIZE:
        return "STABILIZE";
    case MODE_LOITER:
        return "LOITER";
    case MODE_RTL:
        return "RTL";
    case MODE_LAND:
        return "LAND";
    }
    return "?";
}

/* Велику структуру передаємо через вказівник на const: без копіювання і без змін */
static void print_telemetry(const Telemetry *t)
{
    printf("t=%u мс  %.5f, %.5f  alt=%.1f м  %s\n", (unsigned)t->time_ms,
           t->position.lat, t->position.lon, t->altitude, mode_name(t->mode));
}

int main(void)
{
    printf("=== struct ===\n");
    Telemetry t = {1000, {50.45010, 30.52340}, 35.5f, MODE_LOITER};
    print_telemetry(&t);
    t.altitude = 42.0f;              /* доступ до поля - через крапку */
    t.mode = MODE_RTL;
    print_telemetry(&t);
    printf("sizeof(Telemetry) = %zu байт\n", sizeof(Telemetry));

    printf("=== масив структур: маршрут ===\n");
    GeoPoint route[] = {
        {50.4501, 30.5234},
        {50.4520, 30.5260},
        {50.4535, 30.5301},
    };
    size_t count = sizeof(route) / sizeof(route[0]);
    for (size_t i = 0; i < count; i++) {
        printf("WP%zu: %.4f, %.4f\n", i + 1, route[i].lat, route[i].lon);
    }

    printf("=== модуль battery ===\n");
    Battery pack;
    battery_init(&pack, 4, 5000);
    printf("старт: %d%%\n", battery_percent(&pack));
    for (int minute = 1; minute <= 4; minute++) {
        battery_consume(&pack, 1000);
        printf("хв %d: %d%%%s\n", minute, battery_percent(&pack),
               battery_is_low(&pack) ? " - LOW, повертаємося" : "");
    }

    printf("=== union ===\n");
    FloatBytes fb;
    fb.value = 15.4f;
    printf("15.4f у байтах: %02X %02X %02X %02X\n", fb.bytes[0], fb.bytes[1], fb.bytes[2], fb.bytes[3]);
    return 0;
}
