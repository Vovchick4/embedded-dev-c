/* test_guard.c — модульні тести вартового (без дрона, без MAVLink).
 *
 *   cmake --build build && ctest --test-dir build      (або ./build/test_guard)
 */
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

#include "guard.h"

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

/* Типовий «усе добре» стан: у повітрі, 80 %, 50 м від дому, 20 м висоти, 3D Fix */
static GuardInput normal(void)
{
    GuardInput in = {true, true, 80, 50.0, 20.0, 3};
    return in;
}

int main(void)
{
    GuardConfig cfg;
    guard_default_config(&cfg);
    GuardInput in = normal();
    check(guard_check(&cfg, &in) == GUARD_OK, "усе добре -> OK");

    in = normal();
    in.battery_pct = 25;
    check(guard_check(&cfg, &in) == GUARD_BATT_LOW, "25 % -> BATT_LOW");
    in.battery_pct = 15;
    check(guard_check(&cfg, &in) == GUARD_BATT_CRIT, "15 % -> лише BATT_CRIT (без BATT_LOW)");
    in.battery_pct = -1;
    check(guard_check(&cfg, &in) == GUARD_OK, "заряд невідомий (-1) -> без попереджень про батарею");

    in = normal();
    in.dist_home_m = 151.0;
    check(guard_check(&cfg, &in) == GUARD_TOO_FAR, "151 м -> TOO_FAR");
    in.armed = false;
    check(guard_check(&cfg, &in) == GUARD_OK, "на землі (DISARMED) відстань не перевіряємо");
    in = normal();
    in.dist_home_m = -1.0;
    check(guard_check(&cfg, &in) == GUARD_OK, "відстань невідома -> без TOO_FAR");

    in = normal();
    in.rel_alt_m = 75.0;
    check(guard_check(&cfg, &in) == GUARD_TOO_HIGH, "75 м -> TOO_HIGH");

    in = normal();
    in.gps_fix = 2;
    check(guard_check(&cfg, &in) == GUARD_GPS_BAD, "2D Fix -> GPS_BAD");

    in = normal();
    in.link_ok = false;
    in.battery_pct = 5;
    check(guard_check(&cfg, &in) == GUARD_LINK_LOST, "немає зв'язку -> лише LINK_LOST (дані застарілі)");

    in = normal();
    in.battery_pct = 10;
    in.dist_home_m = 300.0;
    unsigned f = guard_check(&cfg, &in);
    check(f == (GUARD_BATT_CRIT | GUARD_TOO_FAR), "кілька проблем одночасно");

    char buf[64];
    guard_flags_text(f, buf, sizeof(buf));
    check(strcmp(buf, "BATT_CRIT|TOO_FAR") == 0, "текст: BATT_CRIT|TOO_FAR");
    guard_flags_text(GUARD_OK, buf, sizeof(buf));
    check(strcmp(buf, "OK") == 0, "текст: OK");
    char small[6];
    guard_flags_text(GUARD_BATT_LOW | GUARD_GPS_BAD, small, sizeof(small));
    check(strlen(small) < sizeof(small), "замалий буфер — без переповнення");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
