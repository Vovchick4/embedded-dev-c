/* Урок 5. Зліт на 10 м, зависання, посадка — кожен крок розписано явно.
 *
 *   ./lesson05_takeoff_land                       — tcp:127.0.0.1:5762
 *   ./lesson05_takeoff_land tcp:127.0.0.1:5762 15 — зліт на 15 м
 *
 * Порядок: HEARTBEAT -> частота телеметрії -> позиція (EKF) -> GUIDED -> ARM (з повторами)
 *          -> TAKEOFF -> чекати висоту -> висіти -> LAND -> чекати DISARM.
 *
 * ТІЛЬКИ ДЛЯ SITL. На справжньому дроні — лише з пілотом з пультом напоготові (урок 8).
 */
#include <stdio.h>
#include <stdlib.h>

#include "drone.h"

int main(int argc, char **argv)
{
    const char *url = argc > 1 ? argv[1] : MAV_LINK_DEFAULT_URL;
    float alt_m = argc > 2 ? (float)atof(argv[2]) : 10.0f;

    MavLink link;
    Drone d;
    printf("Підключаюся до %s ...\n", url);
    if (mav_open(&link, url) != 0) {
        printf("Автопілот не знайдено. Чи запущено SITL?\n");
        return 1;
    }
    drone_init(&d, &link);
    if (!drone_wait_heartbeat(&d, 10000)) {
        printf("Автопілот не знайдено за 10 с (немає HEARTBEAT).\n");
        return 1;
    }
    printf("Автопілот знайдено (sysid %u).\n", link.target_sysid);
    drone_request_default_streams(&d);

    printf("Чекаю позицію від EKF ...\n");
    if (!drone_wait_position(&d, 90)) {
        printf("Немає позиції за 90 с. Подивись повідомлення PreArm у GCS.\n");
        return 1;
    }

    /* 1. Режим GUIDED (4): лише в ньому автопілот слухає наші TAKEOFF і точки */
    if (!drone_set_mode(&d, COPTER_GUIDED, 3000)) {
        return 1;
    }
    printf("Режим GUIDED.\n");

    /* 2. ARM з повторами: перші десятки секунд pre-arm перевірки не пройдені */
    bool armed = false;
    for (int attempt = 1; attempt <= 10 && !armed; attempt++) {
        int r = drone_command(&d, MAV_CMD_COMPONENT_ARM_DISARM,
                              1,                 /* param1: 1 = ARM, 0 = DISARM */
                              0, 0, 0, 0, 0, 0, 1500);
        if (r == MAV_RESULT_ACCEPTED) {
            drone_spin(&d, 500);                 /* дати HEARTBEAT показати ARMED */
            armed = d.armed;
        }
        if (armed) {
            printf("ARM: успішно\n");
        } else {
            printf("ARM: відмова (%s), спроба %d/10\n", mav_result_name(r), attempt);
            drone_spin(&d, 3000);                /* чекаємо, але читаємо повідомлення! */
        }
    }
    if (!armed) {
        printf("Не вдалося увімкнути мотори.\n");
        return 1;
    }
    d.have_home = true;                          /* дім = місце ARM */
    d.home = d.pos;

    /* 3. Зліт: одразу після ARM (інакше через кілька секунд мотори вимкнуться самі) */
    int r = drone_command(&d, MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0,
                          alt_m,                 /* param7: висота над домом, м */
                          1500);
    if (r != MAV_RESULT_ACCEPTED) {
        printf("TAKEOFF: відмова (%s)\n", mav_result_name(r));
        return 1;
    }
    printf("Злітаю на %.0f м ...\n", alt_m);

    /* 4. ACCEPTED — це «почав», а не «злетів». Чекаємо 95 % висоти з тайм-аутом */
    bool reached = false;
    for (int s = 0; s < 40 && !reached; s++) {
        printf("  висота %.1f м\n", d.rel_alt_m);
        reached = d.rel_alt_m >= alt_m * 0.95;
        if (!reached) {
            drone_spin(&d, 1000);
        }
    }
    if (!reached) {
        printf("Висоту не набрано за 40 с — сідаємо.\n");
    } else {
        printf("Висоту набрано, висимо 5 с.\n");
        drone_spin(&d, 5000);
    }

    /* 5. Посадка: режим LAND (9). Мотори ArduPilot вимкне сам після торкання землі */
    if (!drone_set_mode(&d, COPTER_LAND, 3000)) {
        printf("LAND не ввімкнувся! Перемкни режим у GCS.\n");
        return 1;
    }
    printf("LAND: режим увімкнено.\n");

    /* 6. Кінець польоту — коли ARMED зникло з HEARTBEAT */
    for (int s = 0; s < 60 && d.armed; s++) {
        printf("  висота %.1f м\n", d.rel_alt_m);
        drone_spin(&d, 1000);
    }
    if (d.armed) {
        printf("Не дочекалися посадки за 60 с.\n");
        return 1;
    }
    printf("Сіли, мотори вимкнено. Готово.\n");
    mav_close(&link);
    return 0;
}
