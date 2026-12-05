/* Урок 5. Політ у точку 50 м на північ і 30 м на схід від дому, назад і посадка.
 * Усі кроки — готові функції з common/drone.c.
 *
 *   ./lesson05_goto                     — tcp:127.0.0.1:5762
 *   ./lesson05_goto serial:/dev/ttyACM0:115200
 *
 * ТІЛЬКИ ДЛЯ SITL. На справжньому дроні — лише з пілотом з пультом напоготові (урок 8).
 */
#include <stdio.h>

#include "drone.h"

#define FLIGHT_ALT_M 15.0f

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

    printf("Чекаю позицію від EKF ...\n");
    if (!drone_wait_position(&d, 90)) {
        printf("Немає позиції за 90 с.\n");
        return 1;
    }
    printf("Позиція готова.\n");

    if (!drone_set_mode(&d, COPTER_GUIDED, 3000) || !drone_arm(&d, 10, 3000) ||
        !drone_takeoff(&d, FLIGHT_ALT_M, 40)) {
        printf("Зліт не вдався.\n");
        if (d.armed) {
            drone_set_mode(&d, COPTER_LAND, 3000);
        }
        return 1;
    }

    LatLon target = geo_offset_m(d.home, 50.0, 30.0);
    printf("Дім:   %.7f, %.7f (AMSL %.1f м)\n", d.home.lat_deg, d.home.lon_deg, d.home_amsl_m);
    printf("Ціль:  %.7f, %.7f (відстань %.1f м)\n", target.lat_deg, target.lon_deg,
           geo_distance_m(d.home, target));
    printf("У MAVLink: lat %d, lon %d (градуси * 10^7), висота %.1f м НАД ДОМОМ\n",
           (int)geo_deg_to_e7(target.lat_deg), (int)geo_deg_to_e7(target.lon_deg), FLIGHT_ALT_M);

    printf("Летимо до цілі ...\n");
    bool ok = drone_goto(&d, target, FLIGHT_ALT_M, 2.0, 60);
    if (ok) {
        printf("Прилетіли. Висимо 5 с.\n");
        drone_spin(&d, 5000);
        printf("Летимо назад до дому ...\n");
        ok = drone_goto(&d, d.home, FLIGHT_ALT_M, 2.0, 60);
    }

    printf("Сідаємо.\n");
    if (!drone_set_mode(&d, COPTER_LAND, 3000)) {
        printf("LAND не ввімкнувся! Перемкни режим у GCS.\n");
        return 1;
    }
    if (!drone_wait_disarmed(&d, 60)) {
        return 1;
    }
    printf("Сіли за %.1f м від дому. Готово.\n", drone_distance_from_home(&d));
    mav_close(&link);
    return ok ? 0 : 1;
}
