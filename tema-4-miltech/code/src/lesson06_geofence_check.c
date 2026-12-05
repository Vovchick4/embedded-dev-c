/* Урок 6. Власна геозона: коло 80 м навколо дому + заборонений полігон.
 *
 *   ./lesson06_geofence_check                 — лише спостерігати (ти літаєш з GCS), 300 с
 *   ./lesson06_geofence_check --act           — при порушенні ввімкнути RTL
 *   ./lesson06_geofence_check --act --fly     — програма сама злетить і полетить у зону (демо)
 *   ./lesson06_geofence_check --act --fly tcp:127.0.0.1:5762 120
 *
 * Це «перший рубіж» (попередити, не планувати маршрут у зону). «Останній рубіж» —
 * вбудована геозона ArduPilot (FENCE_*), вона працює на борту навіть без зв'язку.
 * ТІЛЬКИ ДЛЯ SITL.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "drone.h"

#define CIRCLE_RADIUS_M 80.0

/* Заборонена зона: прямокутник 30..50 м на північ, 10..40 м на схід (вершини по колу) */
static const PointM NO_FLY[] = {{30.0, 10.0}, {30.0, 40.0}, {50.0, 40.0}, {50.0, 10.0}};
#define NO_FLY_COUNT (sizeof(NO_FLY) / sizeof(NO_FLY[0]))

typedef enum { ZONE_OK, ZONE_OUTSIDE_CIRCLE, ZONE_NO_FLY } ZoneStatus;

static ZoneStatus check_zone(PointM p)
{
    PointM home = {0.0, 0.0};
    if (!geo_in_circle(p, home, CIRCLE_RADIUS_M)) {
        return ZONE_OUTSIDE_CIRCLE;
    }
    if (geo_in_polygon(p, NO_FLY, NO_FLY_COUNT)) {
        return ZONE_NO_FLY;
    }
    return ZONE_OK;
}

static const char *zone_text(ZoneStatus z)
{
    switch (z) {
    case ZONE_OK: return "OK";
    case ZONE_OUTSIDE_CIRCLE: return "ЗА МЕЖЕЮ КОЛА";
    case ZONE_NO_FLY: return "У ЗАБОРОНЕНІЙ ЗОНІ";
    }
    return "?";
}

int main(int argc, char **argv)
{
    bool act = false;
    bool fly = false;
    const char *url = MAV_LINK_DEFAULT_URL;
    int seconds = 300;
    int positional = 0;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--act") == 0) {
            act = true;
        } else if (strcmp(argv[i], "--fly") == 0) {
            fly = true;
        } else if (positional++ == 0) {
            url = argv[i];
        } else {
            seconds = atoi(argv[i]);
        }
    }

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
    if (!drone_wait_position(&d, 90)) {
        printf("Немає позиції за 90 с.\n");
        return 1;
    }
    if (!d.have_home) {
        /* Ми не робили ARM самі — беремо дім як позицію на старті програми */
        d.have_home = true;
        d.home = d.pos;
    }

    printf("Стежу %d с. Коло %.1f м, заборонена зона 30..50 м пн / 10..40 м сх.%s\n",
           seconds, CIRCLE_RADIUS_M, act ? " Режим --act: при порушенні RTL." : "");

    if (fly) {
        if (!drone_set_mode(&d, COPTER_GUIDED, 3000) || !drone_arm(&d, 10, 3000) ||
            !drone_takeoff(&d, 10.0f, 40)) {
            printf("Зліт не вдався.\n");
            return 1;
        }
        d.home = d.pos;
        LatLon into_zone = geo_offset_m(d.home, 40.0, 25.0);   /* точка всередині зони */
        printf("Демо: летимо в точку 40 м пн / 25 м сх (всередині зони).\n");
        drone_send_goto(&d, into_zone, 10.0f);  /* не чекаємо — стежимо в циклі нижче */
    }

    bool triggered = false;   /* RTL вмикаємо один раз, щоб оператор міг перехопити керування */
    for (int s = 0; s < seconds; s++) {
        PointM p = geo_to_local_m(d.home, d.pos);
        ZoneStatus z = check_zone(p);
        printf("пн %6.1f м, сх %6.1f м, від дому %5.1f м, висота %4.1f м -> %s\n",
               p.north_m, p.east_m, geo_distance_m(d.home, d.pos), d.rel_alt_m, zone_text(z));
        if (z != ZONE_OK && act && !triggered && d.armed) {
            bool ok = drone_set_mode(&d, COPTER_RTL, 3000);
            printf("Порушення! Вмикаю RTL: %s\n", ok ? "успішно" : "ВІДМОВА");
            triggered = ok;
        }
        if (fly && triggered && !d.armed) {
            printf("Дрон повернувся і сів. Готово.\n");
            break;
        }
        if (!drone_spin(&d, 1000)) {
            printf("Зв'язок втрачено.\n");
            return 1;
        }
    }
    mav_close(&link);
    return 0;
}
