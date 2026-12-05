/* test_main.c - тести бібліотеки drone_lib. Окремий виконуваний файл drone_tests. */
#include <math.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

#include "battery.h"
#include "telemetry.h"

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

static bool near(double a, double b)
{
    return fabs(a - b) < 1e-6;
}

int main(void)
{
    /* Готовий код (battery) - ці тести проходять одразу */
    check(battery_percent(16.8, 4) == 100, "battery_percent(16.8 В, 4S) == 100");
    check(battery_percent(14.0, 4) == 0, "battery_percent(14.0 В, 4S) == 0");
    check(battery_percent(15.4, 4) == 50, "battery_percent(15.4 В, 4S) == 50");
    check(battery_percent(20.0, 4) == 100, "battery_percent обмежено зверху 100");
    check(battery_percent(12.0, 0) == 0, "battery_percent(cells = 0) == 0");
    check(strcmp(battery_status(19), "CRITICAL") == 0, "battery_status(19) == CRITICAL");

    /* Вправа 1: checksum */
    check(checksum("") == 0, "checksum(\"\") == 0");
    check(checksum("A") == 65, "checksum(\"A\") == 65");
    check(checksum("AB") == (65 ^ 66), "checksum(\"AB\") == 65 ^ 66");
    check(checksum("ALT=120.5;BAT=50;GPS=1") == 107, "checksum(кадр) == 107");

    /* Вправа 2: format_frame */
    char buf[64];
    TelemetryFrame f1 = {120.5, 87, true};
    check(format_frame(&f1, buf, sizeof(buf)) && strcmp(buf, "ALT=120.5;BAT=87;GPS=1") == 0,
          "format_frame({120.5, 87, true})");
    TelemetryFrame f2 = {0.0, 0, false};
    check(format_frame(&f2, buf, sizeof(buf)) && strcmp(buf, "ALT=0.0;BAT=0;GPS=0") == 0,
          "format_frame({0, 0, false}) - один знак після коми");
    char tiny[8];
    check(!format_frame(&f1, tiny, sizeof(tiny)) && strlen(tiny) == 7, "format_frame у замалий буфер -> false, обрізано");

    /* Вправа 3: is_frame_valid */
    TelemetryFrame low_edge = {-50.0, 0, false};
    TelemetryFrame high_edge = {1000.0, 100, false};
    TelemetryFrame too_high = {1000.1, 50, true};
    TelemetryFrame bat_101 = {10.0, 101, true};
    TelemetryFrame bat_neg = {10.0, -1, true};
    check(is_frame_valid(&f1), "is_frame_valid({120.5, 87})");
    check(is_frame_valid(&low_edge) && is_frame_valid(&high_edge), "is_frame_valid на межах");
    check(!is_frame_valid(&too_high), "!is_frame_valid(висота 1000.1)");
    check(!is_frame_valid(&bat_101) && !is_frame_valid(&bat_neg), "!is_frame_valid(заряд 101 / -1)");

    /* Вправа 4: parse_frame */
    TelemetryFrame f = {0.0, 0, false};
    check(parse_frame("ALT=120.5;BAT=87;GPS=1", &f) && near(f.altitude, 120.5) && f.battery == 87 && f.gps_fix,
          "parse_frame(\"ALT=120.5;BAT=87;GPS=1\")");
    check(parse_frame("ALT=-2.0;BAT=5;GPS=0", &f) && near(f.altitude, -2.0) && f.battery == 5 && !f.gps_fix,
          "parse_frame(\"ALT=-2.0;BAT=5;GPS=0\")");
    TelemetryFrame keep = {1.0, 2, true};
    check(!parse_frame("", &keep), "parse_frame(\"\") -> false");
    check(!parse_frame("BAT=87;ALT=1.0;GPS=1", &keep), "parse_frame(неправильний порядок) -> false");
    check(!parse_frame("ALT=abc;BAT=87;GPS=1", &keep), "parse_frame(ALT=abc) -> false");
    check(!parse_frame("ALT=1.0;BAT=8x;GPS=1", &keep), "parse_frame(BAT=8x) -> false");
    check(!parse_frame("ALT=1.0;BAT=87;GPS=2", &keep), "parse_frame(GPS=2) -> false");
    check(!parse_frame("ALT=1.0;BAT=87;GPS=11", &keep), "parse_frame(GPS=11) -> false");
    check(!parse_frame("ALT=1.0;BAT=87", &keep), "parse_frame(без GPS) -> false");
    check(near(keep.altitude, 1.0) && keep.battery == 2 && keep.gps_fix, "після невдалого parse_frame *out не змінено");

    /* Вправи 2 + 4 разом: туди й назад */
    TelemetryFrame src = {75.5, 42, true};
    TelemetryFrame dst = {0.0, 0, false};
    check(format_frame(&src, buf, sizeof(buf)) && parse_frame(buf, &dst) && near(dst.altitude, 75.5) &&
              dst.battery == 42 && dst.gps_fix,
          "parse_frame(format_frame(x)) == x");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
