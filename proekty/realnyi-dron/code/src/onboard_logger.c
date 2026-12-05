/* onboard_logger.c — програма для Raspberry Pi на дроні (проєкт «Реальний дрон + Raspberry Pi»).
 *
 * Що робить:
 *   - підключається до польотного контролера по UART (TELEM2) або, для перевірки вдома, по TCP до SITL;
 *   - просить частоту телеметрії (MAV_CMD_SET_MESSAGE_INTERVAL);
 *   - раз на секунду пише рядок у CSV-журнал (позиція, висота, батарея, GPS, відстань від дому);
 *   - «вартовий»: при низькому заряді, відльоті, великій висоті, поганому GPS, втраті зв'язку
 *     друкує попередження і надсилає STATUSTEXT у наземну станцію (видно в Mission Planner).
 *
 * Програма НІЧОГО НЕ КЕРУЄ: не перемикає режими, не надсилає команд польоту.
 * Безпека — пілот з пультом і failsafe-и ArduPilot.
 *
 *   ./onboard_logger                                  — serial:/dev/serial0:921600 (Pi 5, TELEM2)
 *   ./onboard_logger tcp:127.0.0.1:5763               — перевірка з SITL (порт SERIAL2)
 *   ./onboard_logger serial:/dev/ttyACM0:115200 --seconds 60 --log test.csv
 *   ./onboard_logger --max-dist 100 --low-batt 35
 */
#include <math.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "drone.h"
#include "guard.h"

#define DEFAULT_URL "serial:/dev/serial0:921600"

static volatile sig_atomic_t g_stop = 0;

static void on_signal(int sig)
{
    (void)sig;
    g_stop = 1;                    /* Ctrl+C або systemctl stop: акуратно закрити журнал */
}

/* Повідомлення в наземну станцію: до 50 символів, латиницею. */
static void send_statustext(MavLink *link, uint8_t severity, const char *text)
{
    char buf[51];
    memset(buf, 0, sizeof(buf));
    strncpy(buf, text, 50);
    mavlink_message_t msg;
    mavlink_msg_statustext_pack(link->sysid, link->compid, &msg, severity, buf, 0, 0);
    mav_send(link, &msg);
}

static void usage(const char *prog)
{
    printf("Використання: %s [АДРЕСА] [--log ФАЙЛ] [--seconds N] [--max-dist М] [--max-alt М]\n"
           "                [--low-batt %%] [--crit-batt %%] [--sysid N]\n"
           "АДРЕСА за замовчуванням: %s\n", prog, DEFAULT_URL);
}

int main(int argc, char **argv)
{
    const char *url = DEFAULT_URL;
    const char *log_path = NULL;
    int seconds = 0;               /* 0 — працювати, поки не зупинять */
    int sysid = 1;                 /* бортовий комп'ютер має той самий sysid, що й дрон */
    GuardConfig cfg;
    guard_default_config(&cfg);

    for (int i = 1; i < argc; i++) {
        const char *a = argv[i];
        bool has_value = i + 1 < argc;
        if (strcmp(a, "--log") == 0 && has_value) {
            log_path = argv[++i];
        } else if (strcmp(a, "--seconds") == 0 && has_value) {
            seconds = atoi(argv[++i]);
        } else if (strcmp(a, "--max-dist") == 0 && has_value) {
            cfg.max_dist_m = atof(argv[++i]);
        } else if (strcmp(a, "--max-alt") == 0 && has_value) {
            cfg.max_alt_m = atof(argv[++i]);
        } else if (strcmp(a, "--low-batt") == 0 && has_value) {
            cfg.low_batt_pct = atoi(argv[++i]);
        } else if (strcmp(a, "--crit-batt") == 0 && has_value) {
            cfg.crit_batt_pct = atoi(argv[++i]);
        } else if (strcmp(a, "--sysid") == 0 && has_value) {
            sysid = atoi(argv[++i]);
        } else if (a[0] == '-') {
            usage(argv[0]);
            return 1;
        } else {
            url = a;
        }
    }

    /* Ім'я журналу за часом старту: flight_20261205_143000.csv */
    char auto_name[64];
    if (log_path == NULL) {
        time_t now = time(NULL);
        strftime(auto_name, sizeof(auto_name), "flight_%Y%m%d_%H%M%S.csv", localtime(&now));
        log_path = auto_name;
    }

    signal(SIGINT, on_signal);
    signal(SIGTERM, on_signal);

    MavLink link;
    printf("Підключаюся до %s ...\n", url);
    if (mav_open(&link, url) != 0) {
        printf("Не вдалося відкрити канал. Перевір дроти TX/RX, raspi-config і SERIAL2_* (урок 8).\n");
        return 1;
    }
    /* Ми — бортовий комп'ютер: compid 191, тип ONBOARD_CONTROLLER */
    mav_set_identity(&link, (uint8_t)sysid, MAV_COMP_ID_ONBOARD_COMPUTER, MAV_TYPE_ONBOARD_CONTROLLER);

    Drone d;
    drone_init(&d, &link);
    if (!drone_wait_heartbeat(&d, 10000)) {
        printf("Немає HEARTBEAT від контролера за 10 с.\n");
        printf("Перевір: TX->RX, RX->TX, GND; SERIAL2_PROTOCOL=2; SERIAL2_BAUD=921; швидкість в адресі.\n");
        mav_close(&link);
        return 1;
    }
    printf("Контролер знайдено (sysid %u). Ми: sysid %u, compid %u.\n",
           link.target_sysid, link.sysid, link.compid);
    drone_request_default_streams(&d);

    FILE *log = fopen(log_path, "w");
    if (log == NULL) {
        perror(log_path);
        mav_close(&link);
        return 1;
    }
    fprintf(log, "t_s,mode,armed,lat,lon,rel_alt_m,amsl_m,speed_m_s,battery_pct,battery_v,"
                 "gps_fix,sats,dist_home_m,warnings\n");
    printf("Журнал: %s. Пороги: відстань %.0f м, висота %.0f м, заряд %d/%d %%.\n", log_path,
           cfg.max_dist_m, cfg.max_alt_m, cfg.low_batt_pct, cfg.crit_batt_pct);
    send_statustext(&link, MAV_SEVERITY_INFO, "Pi logger started");

    uint64_t start = mav_now_ms();
    uint64_t next_row = start + 1000;
    bool was_armed = false;
    bool link_was_ok = true;
    unsigned prev_flags = GUARD_OK;
    int rows = 0;

    while (!g_stop) {
        if (seconds > 0 && mav_now_ms() - start >= (uint64_t)seconds * 1000u) {
            break;
        }
        if (drone_poll(&d, 100) < 0) {
            printf("Канал закрито.\n");
            break;
        }
        /* ArduPilot ставить дім у момент ARM — робимо так само, якщо HOME_POSITION не прийшов */
        if (d.armed && !was_armed && d.have_position) {
            d.have_home = true;
            d.home = d.pos;
            printf("ARM: дім %.7f, %.7f\n", d.home.lat_deg, d.home.lon_deg);
        }
        was_armed = d.armed;

        if (mav_now_ms() < next_row) {
            continue;
        }
        next_row += 1000;

        bool link_ok = drone_link_ok(&d);
        if (link_ok && !link_was_ok) {
            printf("Зв'язок відновлено — знову просимо телеметрію.\n");
            drone_request_default_streams(&d);
        }
        link_was_ok = link_ok;

        GuardInput in;
        in.link_ok = link_ok;
        in.armed = d.armed;
        in.battery_pct = d.battery_percent;
        in.dist_home_m = drone_distance_from_home(&d);
        in.rel_alt_m = d.rel_alt_m;
        in.gps_fix = d.gps_fix;
        unsigned flags = guard_check(&cfg, &in);
        char flags_text[40];       /* найдовший: "BATT_CRIT|TOO_FAR|TOO_HIGH|GPS_BAD" */
        guard_flags_text(flags, flags_text, sizeof(flags_text));

        double t = (mav_now_ms() - start) / 1000.0;
        double speed = sqrt(d.vn_m_s * d.vn_m_s + d.ve_m_s * d.ve_m_s);
        fprintf(log, "%.1f,%s,%d,%.7f,%.7f,%.2f,%.2f,%.2f,%d,%.2f,%u,%u,%.1f,%s\n", t,
                copter_mode_name(d.custom_mode), d.armed ? 1 : 0, d.pos.lat_deg, d.pos.lon_deg,
                d.rel_alt_m, d.alt_amsl_m, speed, d.battery_percent, d.battery_v, d.gps_fix,
                d.satellites, in.dist_home_m, flags_text);
        fflush(log);               /* живлення можуть вимкнути будь-коли — пишемо одразу */
        rows++;

        if (flags != prev_flags) {
            printf("[%6.1f с] вартовий: %s\n", t, flags_text);
            if (flags != GUARD_OK && !(flags & GUARD_LINK_LOST)) {
                char text[51];
                snprintf(text, sizeof(text), "Pi guard: %s", flags_text);
                uint8_t sev = (flags & (GUARD_BATT_CRIT | GUARD_TOO_FAR)) ? MAV_SEVERITY_CRITICAL
                                                                           : MAV_SEVERITY_WARNING;
                send_statustext(&link, sev, text);
            }
            prev_flags = flags;
        }
        if (rows % 10 == 1) {
            printf("[%6.1f с] %s %s, висота %.1f м, від дому %.1f м, батарея %d%%, GPS %u/%u\n", t,
                   copter_mode_name(d.custom_mode), d.armed ? "ARMED" : "DISARMED", d.rel_alt_m,
                   in.dist_home_m, d.battery_percent, d.gps_fix, d.satellites);
        }
    }

    fclose(log);
    printf("Записано рядків: %d у %s. Готово.\n", rows, log_path);
    mav_close(&link);
    return 0;
}
