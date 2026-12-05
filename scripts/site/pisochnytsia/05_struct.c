/* Структури і enum: телеметрія дрона (тема 1, урок 9) */
#include <stdint.h>
#include <stdio.h>

typedef enum { MODE_STABILIZE, MODE_LOITER, MODE_RTL, MODE_LAND } FlightMode;

typedef struct {
    double lat;
    double lon;
} GeoPoint;

typedef struct {
    uint32_t time_ms;
    GeoPoint position;
    float altitude;
    FlightMode mode;
} Telemetry;

static const char *mode_name(FlightMode mode)
{
    static const char *names[] = {"STABILIZE", "LOITER", "RTL", "LAND"};
    return (mode >= MODE_STABILIZE && mode <= MODE_LAND) ? names[mode] : "?";
}

static void print_telemetry(const Telemetry *t)
{
    printf("t=%u мс  %.5f, %.5f  alt=%.1f м  %s\n", (unsigned)t->time_ms,
           t->position.lat, t->position.lon, t->altitude, mode_name(t->mode));
}

int main(void)
{
    Telemetry t = {1000, {50.45010, 30.52340}, 35.5f, MODE_LOITER};
    print_telemetry(&t);
    t.altitude = 42.0f;
    t.mode = MODE_RTL;
    print_telemetry(&t);
    printf("sizeof(GeoPoint) = %zu, sizeof(Telemetry) = %zu байт\n", sizeof(GeoPoint), sizeof(Telemetry));
    return 0;
}
