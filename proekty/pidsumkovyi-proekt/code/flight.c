/* Політ через MAVLink C library (c_library_v2) і TCP-сокет.
 * Схема та сама, що в темі 4: сокет -> байти -> mavlink_parse_char -> повідомлення -> структура Drone.
 */
#define _POSIX_C_SOURCE 200809L   /* clock_gettime, nanosleep, сокети — частина POSIX, не «чистого» C11 */

#include "flight.h"

#include <arpa/inet.h>
#include <math.h>
#include <netinet/in.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>

#include "ardupilotmega/mavlink.h"

#define GCS_SYSID 245                          /* хто МИ в мережі MAVLink (255 зазвичай у Mission Planner) */
#define GCS_COMPID MAV_COMP_ID_MISSIONPLANNER
#define ARRIVED_RADIUS_M 4.0                   /* ближче — вважаємо, що долетіли */

double now_s(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec / 1e9;
}

static void sleep_s(double seconds)
{
    struct timespec ts;
    ts.tv_sec = (time_t)seconds;
    ts.tv_nsec = (long)((seconds - (double)ts.tv_sec) * 1e9);
    nanosleep(&ts, NULL);
}

static void lost_link(Drone *drone)
{
    if (drone->sock >= 0) {
        printf("!!! Зв'язок з автопілотом розірвано\n");
        close(drone->sock);
        drone->sock = -1;
    }
}

/* Упакувати повідомлення в байти і відправити в сокет. */
static void send_message(Drone *drone, const mavlink_message_t *msg)
{
    uint8_t buf[MAVLINK_MAX_PACKET_LEN];
    uint16_t len = mavlink_msg_to_send_buffer(buf, msg);
    if (drone->sock >= 0 && send(drone->sock, buf, len, 0) < 0) {
        lost_link(drone);
    }
}

/* Наш «пульс»: я наземна станція, я жива. Автопілот за ним бачить, що GCS на зв'язку. */
static void send_heartbeat(Drone *drone)
{
    mavlink_message_t msg;
    mavlink_msg_heartbeat_pack(GCS_SYSID, GCS_COMPID, &msg, MAV_TYPE_GCS, MAV_AUTOPILOT_INVALID, 0, 0,
                               MAV_STATE_ACTIVE);
    send_message(drone, &msg);
    drone->last_heartbeat_sent_s = now_s();
}

/* Розібрати одне повідомлення і оновити те, що ми знаємо про дрон. */
static void handle_message(Drone *drone, const mavlink_message_t *msg)
{
    if (msg->msgid == MAVLINK_MSG_ID_HEARTBEAT) {
        mavlink_heartbeat_t hb;
        mavlink_msg_heartbeat_decode(msg, &hb);
        /* Через SITL проходять і HEARTBEAT інших наземних станцій (Mission Planner) — їх пропускаємо. */
        if (hb.type == MAV_TYPE_GCS || hb.autopilot == MAV_AUTOPILOT_INVALID) {
            return;
        }
        if (!drone->heartbeat_seen) {
            drone->heartbeat_seen = true;
            drone->target_system = msg->sysid;
            drone->target_component = msg->compid;
        }
        if (msg->sysid == drone->target_system) {
            drone->armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;
            drone->custom_mode = hb.custom_mode;
        }
        return;
    }
    if (!drone->heartbeat_seen || msg->sysid != drone->target_system) {
        return;                                    /* повідомлення не від «нашого» автопілота */
    }
    switch (msg->msgid) {
    case MAVLINK_MSG_ID_GLOBAL_POSITION_INT: {
        mavlink_global_position_int_t pos;
        mavlink_msg_global_position_int_decode(msg, &pos);
        if (pos.lat != 0 || pos.lon != 0) {       /* (0, 0) = GPS ще не готовий */
            drone->position.lat = pos.lat / 1e7;  /* у MAVLink градуси * 10^7, цілим числом */
            drone->position.lon = pos.lon / 1e7;
            drone->position_ok = true;
        }
        drone->relative_alt_m = (float)pos.relative_alt / 1000.0f;   /* мм -> м */
        break;
    }
    case MAVLINK_MSG_ID_SYS_STATUS: {
        mavlink_sys_status_t st;
        mavlink_msg_sys_status_decode(msg, &st);
        drone->battery_percent = st.battery_remaining;                /* -1 = невідомо */
        break;
    }
    case MAVLINK_MSG_ID_COMMAND_ACK: {
        mavlink_command_ack_t ack;
        mavlink_msg_command_ack_decode(msg, &ack);
        drone->ack_command = ack.command;
        drone->ack_result = ack.result;
        break;
    }
    case MAVLINK_MSG_ID_STATUSTEXT: {
        mavlink_statustext_t st;
        mavlink_msg_statustext_decode(msg, &st);
        if (st.severity <= MAV_SEVERITY_WARNING) {
            char text[sizeof(st.text) + 1];
            memcpy(text, st.text, sizeof(st.text));    /* текст може бути без '\0' у кінці */
            text[sizeof(st.text)] = '\0';
            printf("  Автопілот: %s\n", text);
        }
        break;
    }
    default:
        break;
    }
}

void drone_wait(Drone *drone, double seconds)
{
    double end = now_s() + seconds;
    do {
        if (now_s() - drone->last_heartbeat_sent_s >= 1.0) {
            send_heartbeat(drone);
        }
        double left = end - now_s();
        int timeout_ms = left > 0 ? (int)(left * 1000.0) : 0;
        if (timeout_ms > 100) {
            timeout_ms = 100;               /* не спимо довше — щоб вчасно слати HEARTBEAT */
        }
        if (drone->sock < 0) {
            sleep_s(timeout_ms / 1000.0);
            continue;
        }
        struct pollfd p = {drone->sock, POLLIN, 0};
        if (poll(&p, 1, timeout_ms) <= 0) {
            continue;                       /* за цей час нічого не прийшло */
        }
        uint8_t buf[512];
        ssize_t n = recv(drone->sock, buf, sizeof(buf), 0);
        if (n <= 0) {
            lost_link(drone);
            continue;
        }
        for (ssize_t i = 0; i < n; i++) {
            mavlink_message_t msg;
            mavlink_status_t status;
            /* Байти приходять шматками; функція повертає 1, коли зібрала ціле повідомлення. */
            if (mavlink_parse_char(MAVLINK_COMM_0, buf[i], &msg, &status)) {
                handle_message(drone, &msg);
            }
        }
    } while (now_s() < end);
}

static const char *result_name(int result)
{
    switch (result) {
    case MAV_RESULT_ACCEPTED: return "прийнято";
    case MAV_RESULT_TEMPORARILY_REJECTED: return "тимчасово відхилено";
    case MAV_RESULT_DENIED: return "заборонено";
    case MAV_RESULT_UNSUPPORTED: return "не підтримується";
    case MAV_RESULT_FAILED: return "не вдалося";
    case -1: return "немає відповіді";
    default: return "інша відповідь";
    }
}

/* COMMAND_LONG і очікування COMMAND_ACK. Повертає MAV_RESULT_... або -1 (немає відповіді).
 * Параметри 3–6 у наших командах не потрібні, тому завжди 0. */
static int drone_command(Drone *drone, uint16_t command, float p1, float p2, float p7)
{
    for (int attempt = 0; attempt < 3 && drone->sock >= 0; attempt++) {
        mavlink_message_t msg;
        mavlink_msg_command_long_pack(GCS_SYSID, GCS_COMPID, &msg, drone->target_system, drone->target_component,
                                      command, (uint8_t)attempt, p1, p2, 0, 0, 0, 0, p7);
        drone->ack_result = -1;
        send_message(drone, &msg);
        double end = now_s() + 1.5;
        while (now_s() < end && drone->sock >= 0) {
            drone_wait(drone, 0.05);
            if (drone->ack_result != -1 && drone->ack_command == command) {
                return drone->ack_result;
            }
        }
    }
    return -1;
}

static bool drone_set_mode(Drone *drone, uint32_t mode)
{
    return drone_command(drone, MAV_CMD_DO_SET_MODE, MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, (float)mode, 0) ==
           MAV_RESULT_ACCEPTED;
}

bool drone_request_rate(Drone *drone, uint32_t msg_id, float rate_hz)
{
    float interval_us = 1e6f / rate_hz;
    return drone_command(drone, MAV_CMD_SET_MESSAGE_INTERVAL, (float)msg_id, interval_us, 0) ==
           MAV_RESULT_ACCEPTED;
}

bool drone_connect(Drone *drone, const char *host, int port, double timeout_s)
{
    memset(drone, 0, sizeof(*drone));
    drone->sock = -1;
    drone->battery_percent = -1;
    drone->ack_result = -1;
    signal(SIGPIPE, SIG_IGN);    /* запис у розірваний сокет — помилка send(), а не аварійне завершення */

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    if (inet_pton(AF_INET, host, &addr.sin_addr) != 1) {
        printf("Неправильна адреса: %s\n", host);
        return false;
    }

    double deadline = now_s() + timeout_s;
    while (drone->sock < 0 && now_s() < deadline) {
        int s = socket(AF_INET, SOCK_STREAM, 0);
        if (s >= 0 && connect(s, (struct sockaddr *)&addr, sizeof(addr)) == 0) {
            drone->sock = s;
            break;
        }
        if (s >= 0) {
            close(s);
        }
        sleep_s(1.0);                /* SITL ще не запустився — пробуємо раз на секунду */
    }
    if (drone->sock < 0) {
        return false;
    }
    while (!drone->heartbeat_seen && drone->sock >= 0 && now_s() < deadline) {
        drone_wait(drone, 0.2);
    }
    if (!drone->heartbeat_seen) {
        return false;
    }
    /* Позиція 2 рази на секунду, батарея — раз на секунду. */
    drone_request_rate(drone, MAVLINK_MSG_ID_GLOBAL_POSITION_INT, 2.0f);
    drone_request_rate(drone, MAVLINK_MSG_ID_SYS_STATUS, 1.0f);
    return true;
}

void drone_close(Drone *drone)
{
    if (drone->sock >= 0) {
        close(drone->sock);
        drone->sock = -1;
    }
}

bool drone_wait_gps(Drone *drone, double timeout_s)
{
    double deadline = now_s() + timeout_s;
    while (!drone->position_ok && drone->sock >= 0 && now_s() < deadline) {
        drone_wait(drone, 0.5);
    }
    return drone->position_ok;
}

bool arm_and_takeoff(Drone *drone, float altitude_m)
{
    bool started = false;
    for (int attempt = 1; attempt <= 20 && drone->sock >= 0; attempt++) {
        if (!drone_set_mode(drone, MODE_GUIDED)) {
            printf("  режим GUIDED поки не вмикається, спроба %d\n", attempt);
        } else {
            int arm = drone_command(drone, MAV_CMD_COMPONENT_ARM_DISARM, 1, 0, 0);
            if (arm == MAV_RESULT_ACCEPTED) {
                int takeoff = drone_command(drone, MAV_CMD_NAV_TAKEOFF, 0, 0, altitude_m);
                if (takeoff == MAV_RESULT_ACCEPTED) {
                    started = true;
                    break;
                }
                printf("  зліт поки не вдається (%s), спроба %d\n", result_name(takeoff), attempt);
            } else {
                printf("  ARM поки не вдається (%s), спроба %d\n", result_name(arm), attempt);
            }
        }
        drone_wait(drone, 3.0);
    }
    if (!started) {
        printf("Не вдалося злетіти. Причина — у Mission Planner / QGC -> Messages\n");
        return false;
    }
    /* Стан armed приходить у HEARTBEAT раз на секунду — дочекаймося його. */
    double deadline = now_s() + 3.0;
    while (!drone->armed && now_s() < deadline) {
        drone_wait(drone, 0.1);
    }
    while (drone->relative_alt_m < altitude_m - 0.5f) {
        if (!drone->armed || drone->sock < 0) {
            printf("Мотори вимкнулись під час зльоту!\n");
            return false;
        }
        drone_wait(drone, 1.0);
    }
    printf("Злетіли на %.1f м\n", drone->relative_alt_m);
    return true;
}

void guard_check(FlightGuard *guard, GeoPoint now)
{
    Cell cell = geo_to_cell(guard->original, guard->home, now);
    if (!grid_in_bounds(guard->original, cell)) {
        guard->outside_seconds++;
        printf("  !!! ВАРТОВИЙ: дрон ЗА МЕЖАМИ КАРТИ (клітинка %d, %d)\n", cell.row, cell.col);
    } else if (guard->original->cells[cell.row][cell.col] == ZONE) {
        guard->zone_seconds++;
        printf("  !!! ВАРТОВИЙ: дрон У ЗАБОРОНЕНІЙ ЗОНІ (клітинка %d, %d)\n", cell.row, cell.col);
    } else if (!grid_is_free(guard->buffered, cell)) {
        guard->buffer_seconds++;
        printf("  ВАРТОВИЙ: дрон у буфері біля зони (клітинка %d, %d)\n", cell.row, cell.col);
    }
}

void guard_print_report(const FlightGuard *guard)
{
    printf("Звіт вартового: у зоні %d с, у буфері %d с, за межами карти %d с", guard->zone_seconds,
           guard->buffer_seconds, guard->outside_seconds);
    if (guard->zone_seconds == 0 && guard->outside_seconds == 0) {
        printf("  -> ПОЛІТ ЧИСТИЙ\n");
    } else {
        printf("  -> Є ПОРУШЕННЯ!\n");
    }
}

/* SET_POSITION_TARGET_GLOBAL_INT: «лети в цю точку» (працює в режимі GUIDED). */
static void send_goto(Drone *drone, GeoPoint target, float altitude_m)
{
    /* Маска: які поля НЕ брати до уваги. Беремо лише позицію (lat, lon, alt),
     * ігноруємо швидкості, прискорення, курс і швидкість повороту. */
    const uint16_t POSITION_ONLY = 0x0FF8;
    mavlink_message_t msg;
    mavlink_msg_set_position_target_global_int_pack(
        GCS_SYSID, GCS_COMPID, &msg, 0, drone->target_system, drone->target_component,
        MAV_FRAME_GLOBAL_RELATIVE_ALT_INT,          /* висота — над домом, а не над рівнем моря */
        POSITION_ONLY, (int32_t)lround(target.lat * 1e7), (int32_t)lround(target.lon * 1e7), altitude_m, 0, 0, 0,
        0, 0, 0, 0, 0);
    send_message(drone, &msg);
}

bool fly_to(Drone *drone, GeoPoint target, float altitude_m, FlightGuard *guard)
{
    send_goto(drone, target, altitude_m);
    while (true) {
        if (!drone->armed || drone->sock < 0) {
            printf("  Мотори вимкнулись у дорозі!\n");
            return false;
        }
        guard_check(guard, drone->position);
        double left = distance_m(drone->position, target);
        printf("    до точки %d м\n", (int)left);
        if (left < ARRIVED_RADIUS_M) {
            return true;
        }
        drone_wait(drone, 1.0);
    }
}

bool fly_route(Drone *drone, const Grid *grid, GeoPoint home, float altitude_m, const Cell *points, int n,
               FlightGuard *guard)
{
    for (int i = 1; i < n; i++) {
        Offset o = cell_offset(grid, points[i]);
        printf("  -> точка %d/%d: клітинка (%d, %d), %g м північ, %g м схід\n", i, n - 1, points[i].row,
               points[i].col, o.north_m, o.east_m);
        if (!fly_to(drone, offset_to_geo(home, o), altitude_m, guard)) {
            return false;
        }
    }
    return true;
}

void land_and_wait(Drone *drone)
{
    printf("LAND: %s\n", drone_set_mode(drone, MODE_LAND) ? "прийнято" : "не вдалося");
    while (drone->armed && drone->sock >= 0) {
        drone_wait(drone, 1.0);
    }
    printf("Сіли, мотори вимкнено.\n");
}
