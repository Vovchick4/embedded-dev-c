/* Урок 6, SITL-вправа. Маршрут з поверненням за батареєю — доповни TODO 1–2.
 * РОЗВ'ЯЗОК для викладача.
 *
 *   ./scripts/run.sh lesson07_params BATT_CAPACITY 300     — «маленька батарея»
 *   ./scripts/run.sh lesson06_battery_rtl_todo
 *   ./scripts/run.sh lesson07_params BATT_CAPACITY 5200    — повернути як було!
 *
 * Дрон літає квадратом 60 x 60 м по колу, поки батарея не впаде нижче MIN_PERCENT,
 * тоді повертається RTL. ТІЛЬКИ ДЛЯ SITL.
 */
#include <stdio.h>

#include "drone.h"

#define MIN_PERCENT 30
#define ALT_M 15.0f
#define MAX_LAPS 5

/* TODO 1. Чи пора повертатися? Так, якщо заряд відомий (>= 0) і менший за min_percent.
 * Невідомий заряд (-1) — НЕ причина повертатися (але й не привід летіти далеко: подумай,
 * що б ти зробив на справжньому дроні). */
bool should_return(int battery_percent, int min_percent)
{
    return battery_percent >= 0 && battery_percent < min_percent;
}

/* TODO 2. Повернутися додому: увімкнути RTL (drone_set_mode, COPTER_RTL); якщо не вийшло —
 * LAND. Потім дочекатися DISARM (drone_wait_disarmed, 120 с) і надрукувати відстань від дому.
 * Повернути true, якщо сіли. */
bool return_home(Drone *d)
{
    if (drone_set_mode(d, COPTER_RTL, 3000)) {
        printf("RTL: режим увімкнено.\n");
    } else {
        printf("RTL не ввімкнувся — LAND.\n");
        drone_set_mode(d, COPTER_LAND, 3000);
    }
    if (!drone_wait_disarmed(d, 120)) {
        return false;
    }
    printf("Сіли за %.1f м від дому.\n", drone_distance_from_home(d));
    return true;
}

int main(int argc, char **argv)
{
    const char *url = argc > 1 ? argv[1] : MAV_LINK_DEFAULT_URL;
    MavLink link;
    Drone d;
    if (mav_open(&link, url) != 0) {
        printf("Автопілот не знайдено. Чи запущено SITL?\n");
        return 1;
    }
    drone_init(&d, &link);
    if (!drone_wait_heartbeat(&d, 10000)) {
        printf("Автопілот не знайдено за 10 с (немає HEARTBEAT).\n");
        return 1;
    }
    drone_request_default_streams(&d);
    if (!drone_wait_position(&d, 90) || !drone_set_mode(&d, COPTER_GUIDED, 3000) ||
        !drone_arm(&d, 10, 3000) || !drone_takeoff(&d, ALT_M, 40)) {
        printf("Зліт не вдався.\n");
        return 1;
    }
    const PointM square[4] = {{30, -30}, {30, 30}, {-30, 30}, {-30, -30}};
    bool done = false;
    for (int lap = 1; lap <= MAX_LAPS && !done; lap++) {
        for (int i = 0; i < 4 && !done; i++) {
            if (should_return(d.battery_percent, MIN_PERCENT)) {
                printf("Батарея %d%% < %d%% — повертаємося.\n", d.battery_percent, MIN_PERCENT);
                done = true;
                break;
            }
            printf("Коло %d, точка %d, батарея %d%%\n", lap, i + 1, d.battery_percent);
            LatLon wp = geo_offset_m(d.home, square[i].north_m, square[i].east_m);
            if (!drone_goto(&d, wp, ALT_M, 2.0, 60)) {
                done = true;
            }
        }
    }
    bool ok = return_home(&d);
    mav_close(&link);
    return ok ? 0 : 1;
}
