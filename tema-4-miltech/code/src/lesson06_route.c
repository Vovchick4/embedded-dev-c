/* Урок 6. Маршрут-квадрат 40 x 40 м навколо дому з контролем батареї, потім RTL.
 *
 *   ./lesson06_route                    — tcp:127.0.0.1:5762
 *
 * Маршрут задаємо в метрах від дому (масив PointM), перед польотом переводимо в lat/lon.
 * Перед КОЖНОЮ точкою перевіряємо заряд: менше 30 % — переходимо до RTL.
 * ТІЛЬКИ ДЛЯ SITL.
 */
#include <math.h>
#include <stdio.h>

#include "drone.h"

#define FLIGHT_ALT_M 15.0f
#define MIN_BATTERY_PERCENT 30
#define ROUTE_MAX 16

/* (північ, схід) у метрах від дому */
static const PointM SQUARE_M[] = {
    {20.0, -20.0}, {20.0, 20.0}, {-20.0, 20.0}, {-20.0, -20.0}};
#define SQUARE_COUNT (sizeof(SQUARE_M) / sizeof(SQUARE_M[0]))

/* Довжина маршруту: дім -> точки -> дім */
static double route_length_m(const PointM *pts, size_t count)
{
    double total = 0.0;
    PointM prev = {0.0, 0.0};
    for (size_t i = 0; i < count; i++) {
        total += hypot(pts[i].north_m - prev.north_m, pts[i].east_m - prev.east_m);
        prev = pts[i];
    }
    return total + hypot(prev.north_m, prev.east_m);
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
    printf("Автопілот знайдено (sysid %u)\n", link.target_sysid);
    drone_request_default_streams(&d);
    if (!drone_wait_position(&d, 90)) {
        printf("Немає позиції за 90 с.\n");
        return 1;
    }
    printf("Позиція готова.\n");
    printf("Маршрут: %zu точки, довжина з поверненням %.1f м\n", SQUARE_COUNT,
           route_length_m(SQUARE_M, SQUARE_COUNT));

    if (!drone_set_mode(&d, COPTER_GUIDED, 3000) || !drone_arm(&d, 10, 3000) ||
        !drone_takeoff(&d, FLIGHT_ALT_M, 40)) {
        printf("Зліт не вдався.\n");
        if (d.armed) {
            drone_set_mode(&d, COPTER_LAND, 3000);
        }
        return 1;
    }

    /* Метри від дому -> lat/lon (дім відомий лише після ARM) */
    LatLon route[ROUTE_MAX];
    for (size_t i = 0; i < SQUARE_COUNT; i++) {
        route[i] = geo_offset_m(d.home, SQUARE_M[i].north_m, SQUARE_M[i].east_m);
    }

    for (size_t i = 0; i < SQUARE_COUNT; i++) {
        if (d.battery_percent >= 0 && d.battery_percent < MIN_BATTERY_PERCENT) {
            printf("Батарея %d%% < %d%% — маршрут перервано, повертаємося.\n",
                   d.battery_percent, MIN_BATTERY_PERCENT);
            break;
        }
        printf("Точка %zu/%zu, батарея %d%%\n", i + 1, SQUARE_COUNT, d.battery_percent);
        if (!drone_goto(&d, route[i], FLIGHT_ALT_M, 2.0, 60)) {
            printf("Не долетіли до точки %zu — повертаємося.\n", i + 1);
            break;
        }
    }

    /* RTL (режим 6): набрати RTL_ALT, летіти ПО ПРЯМІЙ додому, сісти */
    if (!drone_set_mode(&d, COPTER_RTL, 3000)) {
        printf("RTL не ввімкнувся — сідаємо на місці.\n");
        drone_set_mode(&d, COPTER_LAND, 3000);
    } else {
        printf("RTL: режим увімкнено.\n");
    }
    if (!drone_wait_disarmed(&d, 120)) {
        return 1;
    }
    printf("Сіли за %.1f м від дому. Готово.\n", drone_distance_from_home(&d));
    mav_close(&link);
    return 0;
}
