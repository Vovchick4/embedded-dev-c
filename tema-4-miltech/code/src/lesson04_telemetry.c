/* Урок 4. Телеметрія: позиція, висота, батарея, режим, ARM.
 *
 *   ./lesson04_telemetry                               — tcp:127.0.0.1:5762, 20 с
 *   ./lesson04_telemetry tcp:127.0.0.1:5762 60         — 60 с
 *   ./lesson04_telemetry serial:/dev/ttyAMA0:921600    — Raspberry Pi на дроні (урок 8)
 *   ./lesson04_telemetry --no-rates                    — НЕ просити частоту (подивись, що буде)
 *
 * Тут ми розбираємо повідомлення самі (switch по msgid + mavlink_msg_*_decode),
 * щоб було видно кожне поле. У наступних уроках те саме робить common/drone.c.
 */
#include <math.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "drone.h"     /* лише для copter_mode_name() і mav_result_name() */
#include "mav_link.h"

/* Останні відомі значення телеметрії */
typedef struct {
    bool have_pos;
    double lat, lon, alt_amsl, rel_alt, ground_speed, heading;
    bool have_batt;
    int batt_percent;
    double batt_v;
    int gps_fix, sats;
    bool have_hb;
    uint32_t mode;
    bool armed;
} Telemetry;

/* Попросити повідомлення msgid з частотою hz: COMMAND_LONG(MAV_CMD_SET_MESSAGE_INTERVAL).
 * Відповідь (COMMAND_ACK) не чекаємо тут — вона прийде в головний цикл. */
static void request_interval(MavLink *link, uint32_t msgid, double hz)
{
    mavlink_message_t msg;
    mavlink_msg_command_long_pack(link->sysid, link->compid, &msg,
                                  link->target_sysid, link->target_compid,
                                  MAV_CMD_SET_MESSAGE_INTERVAL, 0,
                                  (float)msgid,            /* param1: яке повідомлення */
                                  (float)(1e6 / hz),       /* param2: інтервал, мкс */
                                  0, 0, 0, 0, 0);
    mav_send(link, &msg);
}

static void handle(MavLink *link, Telemetry *t, const mavlink_message_t *msg)
{
    switch (msg->msgid) {
    case MAVLINK_MSG_ID_HEARTBEAT: {
        mavlink_heartbeat_t hb;
        mavlink_msg_heartbeat_decode(msg, &hb);
        if (hb.type == MAV_TYPE_GCS) {
            return;                      /* HEARTBEAT іншої наземної станції */
        }
        bool armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;
        if (!t->have_hb || hb.custom_mode != t->mode) {
            printf(">>> Режим: %s (%u)\n", copter_mode_name(hb.custom_mode),
                   (unsigned)hb.custom_mode);
        }
        if (!t->have_hb || armed != t->armed) {
            printf(">>> %s\n", armed ? "ARMED (мотори увімкнено)" : "DISARMED (мотори вимкнено)");
        }
        t->have_hb = true;
        t->mode = hb.custom_mode;
        t->armed = armed;
        link->target_sysid = (uint8_t)msg->sysid;
        link->target_compid = msg->compid;
        break;
    }
    case MAVLINK_MSG_ID_GLOBAL_POSITION_INT: {
        mavlink_global_position_int_t p;
        mavlink_msg_global_position_int_decode(msg, &p);
        if (p.lat == 0 && p.lon == 0) {
            t->have_pos = false;         /* EKF ще не готовий */
            break;
        }
        t->have_pos = true;
        t->lat = p.lat / 1e7;            /* градуси * 10^7 -> градуси */
        t->lon = p.lon / 1e7;
        t->alt_amsl = p.alt / 1000.0;    /* мм -> м, над рівнем моря */
        t->rel_alt = p.relative_alt / 1000.0;  /* мм -> м, над домом */
        t->ground_speed = sqrt((double)p.vx * p.vx + (double)p.vy * p.vy) / 100.0;  /* см/с -> м/с */
        t->heading = (p.hdg == UINT16_MAX) ? 0.0 : p.hdg / 100.0;
        break;
    }
    case MAVLINK_MSG_ID_SYS_STATUS: {
        mavlink_sys_status_t s;
        mavlink_msg_sys_status_decode(msg, &s);
        t->have_batt = true;
        t->batt_percent = s.battery_remaining;   /* -1 = автопілот не знає */
        t->batt_v = s.voltage_battery / 1000.0;  /* мВ -> В */
        break;
    }
    case MAVLINK_MSG_ID_GPS_RAW_INT: {
        mavlink_gps_raw_int_t g;
        mavlink_msg_gps_raw_int_decode(msg, &g);
        t->gps_fix = g.fix_type;
        t->sats = g.satellites_visible;
        break;
    }
    case MAVLINK_MSG_ID_COMMAND_ACK: {
        mavlink_command_ack_t a;
        mavlink_msg_command_ack_decode(msg, &a);
        printf("COMMAND_ACK: команда %u -> %s\n", a.command, mav_result_name(a.result));
        break;
    }
    case MAVLINK_MSG_ID_STATUSTEXT: {
        mavlink_statustext_t st;
        mavlink_msg_statustext_decode(msg, &st);
        char text[51];
        memcpy(text, st.text, 50);       /* text[50] може бути без '\0' — додаємо самі */
        text[50] = '\0';
        printf("  [автопілот] %s\n", text);
        break;
    }
    default:
        break;
    }
}

static void print_dashboard(int sec, const Telemetry *t)
{
    printf("[%2d] ", sec);
    if (t->have_pos) {
        printf("%.6f, %.6f | висота %.1f м (AMSL %.1f м) | курс %.0f° | швидкість %.1f м/с",
               t->lat, t->lon, t->rel_alt, t->alt_amsl, t->heading, t->ground_speed);
    } else {
        printf("позиції ще немає");
    }
    if (t->have_batt && t->batt_percent >= 0) {
        printf(" | батарея %d%% %.2f В", t->batt_percent, t->batt_v);
    } else {
        printf(" | батарея: невідомо");
    }
    printf(" | GPS fix %d, супутників %d\n", t->gps_fix, t->sats);
}

int main(int argc, char **argv)
{
    const char *url = MAV_LINK_DEFAULT_URL;
    int seconds = 20;
    bool rates = true;
    int positional = 0;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--no-rates") == 0) {
            rates = false;
        } else if (positional == 0) {
            url = argv[i];
            positional++;
        } else {
            seconds = atoi(argv[i]);
        }
    }

    MavLink link;
    printf("Підключаюся до %s ...\n", url);
    if (mav_open(&link, url) != 0) {
        printf("Автопілот не знайдено. Чи запущено SITL (або чи підключено дрон)?\n");
        return 1;
    }

    Telemetry t;
    memset(&t, 0, sizeof(t));
    mavlink_message_t msg;

    /* Чекаємо HEARTBEAT автопілота до 10 с — щоб знати, кому слати запити */
    uint64_t start = mav_now_ms();
    while (!t.have_hb && mav_now_ms() - start < 10000) {
        if (mav_recv(&link, &msg, 200) == 1) {
            handle(&link, &t, &msg);
        }
    }
    if (!t.have_hb) {
        printf("Автопілот не знайдено за 10 с (немає HEARTBEAT).\n");
        mav_close(&link);
        return 1;
    }
    printf("Автопілот знайдено (sysid %u).\n", link.target_sysid);

    if (rates) {
        /* ArduPilot НЕ шле позицію й батарею, поки не попросиш */
        request_interval(&link, MAVLINK_MSG_ID_GLOBAL_POSITION_INT, 2.0);
        request_interval(&link, MAVLINK_MSG_ID_SYS_STATUS, 1.0);
        request_interval(&link, MAVLINK_MSG_ID_GPS_RAW_INT, 1.0);
    } else {
        printf("Частоту НЕ просимо (--no-rates).\n");
    }

    /* Головний цикл: читаємо все підряд, раз на секунду друкуємо панель */
    uint64_t next_print = mav_now_ms() + 1000;
    for (int sec = 0; sec < seconds;) {
        int rc = mav_recv(&link, &msg, 100);
        if (rc < 0) {
            printf("Зв'язок втрачено.\n");
            mav_close(&link);
            return 1;
        }
        if (rc == 1) {
            handle(&link, &t, &msg);
        }
        if (mav_now_ms() >= next_print) {
            next_print += 1000;
            print_dashboard(sec, &t);
            sec++;
        }
    }
    printf("Отримано повідомлень: %lu, надіслано: %lu. Готово.\n",
           link.msgs_received, link.msgs_sent);
    mav_close(&link);
    return 0;
}
