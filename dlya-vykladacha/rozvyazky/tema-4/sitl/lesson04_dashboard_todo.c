/* Урок 4, SITL-вправа. Приладова панель оператора — доповни TODO 1–3.
 * РОЗВ'ЯЗОК для викладача.
 *
 *   ./scripts/run.sh lesson04_dashboard_todo            — 60 с, tcp:127.0.0.1:5762
 *
 * Поки програма працює, злітай з GCS (GUIDED -> ARM -> Takeoff 10 м) і полетай далі 100 м.
 */
#include <stdio.h>
#include <stdlib.h>

#include "drone.h"

#define WARN_DISTANCE_M 100.0

/* TODO 1. Відстань від точки home до поточної позиції d->pos, м (geo_distance_m).
 * Якщо позиції ще немає (d->have_position == false) — повернути -1. */
double distance_from(const Drone *d, LatLon home)
{
    if (!d->have_position) {
        return -1.0;
    }
    return geo_distance_m(home, d->pos);
}

/* TODO 2. Текст про батарею: -1 -> "невідомо", < 20 -> "КРИТИЧНИЙ", < 40 -> "низький", інакше "норма". */
const char *battery_text(int percent)
{
    if (percent < 0) {
        return "невідомо";
    }
    if (percent < 20) {
        return "КРИТИЧНИЙ";
    }
    if (percent < 40) {
        return "низький";
    }
    return "норма";
}

/* TODO 3. Чи треба попередити оператора: дрон у повітрі (armed) і далі WARN_DISTANCE_M,
 * або батарея відома і нижче 30 %. */
bool need_warning(const Drone *d, double distance_m)
{
    bool far = d->armed && distance_m > WARN_DISTANCE_M;
    bool low = d->battery_percent >= 0 && d->battery_percent < 30;
    return far || low;
}

int main(int argc, char **argv)
{
    const char *url = argc > 1 ? argv[1] : MAV_LINK_DEFAULT_URL;
    int seconds = argc > 2 ? atoi(argv[2]) : 60;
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
    drone_wait_position(&d, 90);
    LatLon home = d.pos;                     /* дім — позиція на старті програми */

    for (int s = 0; s < seconds; s++) {
        double dist = distance_from(&d, home);
        printf("[%2d] %-9s %s | висота %5.1f м | від дому %6.1f м | батарея %3d%% (%s)%s\n",
               s, copter_mode_name(d.custom_mode), d.armed ? "ARMED   " : "DISARMED",
               d.rel_alt_m, dist, d.battery_percent, battery_text(d.battery_percent),
               need_warning(&d, dist) ? "  <<< УВАГА" : "");
        if (!drone_spin(&d, 1000)) {
            printf("Зв'язок втрачено.\n");
            return 1;
        }
    }
    mav_close(&link);
    return 0;
}
