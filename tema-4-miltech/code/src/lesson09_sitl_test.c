/* Урок 9. Автоматичний тест у SITL: сценарій -> перевірка кінцевого стану -> код виходу 0/1.
 *
 *   ./lesson09_sitl_test               — зліт, точка 40 м на північ, RTL, сів біля дому
 *   ./lesson09_sitl_test --battery     — «сідає батарея»: failsafe має сам увімкнути RTL
 *   ./lesson09_sitl_test --gps-loss    — «зник GPS»: автопілот має сам перейти в LAND
 *   ./lesson09_sitl_test --battery tcp:127.0.0.1:5762
 *
 *   ./lesson09_sitl_test && echo "МОЖНА ЗЛИВАТИ" || echo "ЗЛАМАНО"
 *
 * Правила: кожне очікування з тайм-аутом; після тесту повертаємо параметри як були.
 */
#include <stdio.h>
#include <string.h>

#include "drone.h"

#define MAX_STEPS 16

typedef struct {
    const char *name;
    bool ok;
} Step;

typedef struct {
    Step steps[MAX_STEPS];
    int count;
} Report;

static bool add_step(Report *r, const char *name, bool ok)
{
    if (r->count < MAX_STEPS) {
        r->steps[r->count].name = name;
        r->steps[r->count].ok = ok;
        r->count++;
    }
    return ok;
}

static int print_report(const Report *r)
{
    int failed = 0;
    printf("\n===== ЗВІТ ТЕСТУ =====\n");
    for (int i = 0; i < r->count; i++) {
        printf("%s %s\n", r->steps[i].ok ? "[OK]  " : "[FAIL]", r->steps[i].name);
        if (!r->steps[i].ok) {
            failed++;
        }
    }
    if (r->count == 0) {
        failed = 1;                      /* нічого не перевірили — це не «пройдено» */
    }
    printf("%s\n", failed == 0 ? "ТЕСТ ПРОЙДЕНО" : "ТЕСТ ПРОВАЛЕНО");
    return failed == 0 ? 0 : 1;
}

/* Чиста логіка без MAVLink — її перевіряє вправа 1 уроку 9 без симулятора. */
static bool landed_near_home(double distance_m, bool armed, double max_error_m)
{
    return !armed && distance_m >= 0.0 && distance_m <= max_error_m;
}

/* Чекати, поки автопілот САМ перейде в режим mode. */
static bool wait_mode(Drone *d, uint32_t mode, int timeout_s)
{
    for (int s = 0; s < timeout_s; s++) {
        printf("  %2d с: режим %s, висота %.1f м\n", s, copter_mode_name(d->custom_mode),
               d->rel_alt_m);
        if (d->custom_mode == mode) {
            return true;
        }
        if (!drone_spin(d, 1000)) {
            return false;
        }
    }
    return d->custom_mode == mode;
}

/* Сценарій «сідає батарея»: напруга нижче BATT_LOW_VOLT -> failsafe -> RTL. */
static void scenario_battery(Drone *d, Report *r)
{
    float old_act = 0, old_low = 0, old_volt = 12.6f;
    bool saved = drone_param_get(d, "BATT_FS_LOW_ACT", &old_act, 1000) &&
                 drone_param_get(d, "BATT_LOW_VOLT", &old_low, 1000) &&
                 drone_param_get(d, "SIM_BATT_VOLTAGE", &old_volt, 1000);
    if (!add_step(r, "прочитано BATT_FS_LOW_ACT, BATT_LOW_VOLT, SIM_BATT_VOLTAGE", saved)) {
        return;
    }
    bool set = drone_param_set(d, "BATT_FS_LOW_ACT", 2, 1000) &&   /* 2 = RTL */
               drone_param_set(d, "BATT_LOW_VOLT", 10.5f, 1000);
    if (add_step(r, "failsafe батареї налаштовано: < 10.5 В -> RTL", set)) {
        printf("«Розряджаємо» батарею: SIM_BATT_VOLTAGE = 10.0 В ...\n");
        bool drop = drone_param_set(d, "SIM_BATT_VOLTAGE", 10.0f, 1000);
        add_step(r, "напругу знижено (SIM_BATT_VOLTAGE = 10.0)", drop);
        if (drop) {
            add_step(r, "автопілот сам увімкнув RTL", wait_mode(d, COPTER_RTL, 60));
            add_step(r, "сів і вимкнув мотори", drone_wait_disarmed(d, 120));
            add_step(r, "сів не далі 5 м від дому",
                     landed_near_home(drone_distance_from_home(d), d->armed, 5.0));
        }
    }
    /* Прибираємо за собою: наступний тест має стартувати з тими самими умовами */
    drone_param_set(d, "SIM_BATT_VOLTAGE", old_volt, 1000);
    drone_param_set(d, "BATT_LOW_VOLT", old_low, 1000);
    drone_param_set(d, "BATT_FS_LOW_ACT", old_act, 1000);
}

/* Сценарій «зник GPS»: без позиції RTL неможливий -> автопілот має сісти (LAND). */
static void scenario_gps_loss(Drone *d, Report *r)
{
    /* У старих версіях SITL — SIM_GPS_DISABLE=1, у нових — SIM_GPS1_ENABLE=0 */
    const char *param = "SIM_GPS1_ENABLE";
    float off_value = 0.0f, on_value = 1.0f;
    float tmp = 0.0f;
    if (!drone_param_get(d, param, &tmp, 1000)) {
        param = "SIM_GPS_DISABLE";
        off_value = 1.0f;
        on_value = 0.0f;
    }
    printf("Вимикаю GPS у симуляторі (%s) ...\n", param);
    bool off = drone_param_set(d, param, off_value, 1000);
    if (!add_step(r, "GPS вимкнено в симуляторі (SIM_GPS*)", off)) {
        printf("Параметра немає: цей сценарій працює лише в справжньому SITL.\n");
        drone_set_mode(d, COPTER_LAND, 3000);
        drone_wait_disarmed(d, 120);
        return;
    }
    add_step(r, "автопілот сам перейшов у LAND", wait_mode(d, COPTER_LAND, 60));
    add_step(r, "сів і вимкнув мотори", drone_wait_disarmed(d, 120));
    drone_param_set(d, param, on_value, 1000);     /* GPS назад */
}

int main(int argc, char **argv)
{
    bool battery = false;
    bool gps_loss = false;
    const char *url = MAV_LINK_DEFAULT_URL;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--battery") == 0) {
            battery = true;
        } else if (strcmp(argv[i], "--gps-loss") == 0) {
            gps_loss = true;
        } else {
            url = argv[i];
        }
    }

    Report report;
    memset(&report, 0, sizeof(report));
    MavLink link;
    Drone d;

    bool connected = mav_open(&link, url) == 0;
    if (connected) {
        drone_init(&d, &link);
        connected = drone_wait_heartbeat(&d, 10000);
    }
    if (!add_step(&report, "підключення до автопілота", connected)) {
        printf("Автопілот не знайдено. Чи запущено SITL?\n");
        return print_report(&report);
    }
    printf("Автопілот знайдено (sysid %u)\n", link.target_sysid);
    drone_request_default_streams(&d);

    printf("Чекаю позицію від EKF ...\n");
    if (!add_step(&report, "EKF дав позицію", drone_wait_position(&d, 90)) ||
        !add_step(&report, "режим GUIDED", drone_set_mode(&d, COPTER_GUIDED, 3000)) ||
        !add_step(&report, "ARM", drone_arm(&d, 15, 3000)) ||
        !add_step(&report, "зліт на 10 м", drone_takeoff(&d, 10.0f, 40))) {
        if (d.armed) {
            drone_set_mode(&d, COPTER_LAND, 3000);
            drone_wait_disarmed(&d, 60);
        }
        return print_report(&report);
    }

    LatLon target = geo_offset_m(d.home, 40.0, 0.0);
    add_step(&report, "політ до точки 40 м на північ", drone_goto(&d, target, 10.0f, 2.0, 60));

    if (battery) {
        scenario_battery(&d, &report);
    } else if (gps_loss) {
        scenario_gps_loss(&d, &report);
    } else {
        add_step(&report, "режим RTL", drone_set_mode(&d, COPTER_RTL, 3000));
        add_step(&report, "сів і вимкнув мотори", drone_wait_disarmed(&d, 120));
        double err = drone_distance_from_home(&d);
        printf("Відстань від дому після посадки: %.1f м\n", err);
        add_step(&report, "сів не далі 5 м від дому", landed_near_home(err, d.armed, 5.0));
    }
    mav_close(&link);
    return print_report(&report);
}
