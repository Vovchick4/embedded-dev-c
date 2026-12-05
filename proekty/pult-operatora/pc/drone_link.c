#define _POSIX_C_SOURCE 200809L   /* clock_gettime, nanosleep, сокети */

#include "drone_link.h"

#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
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

#define GCS_SYSID 245                          /* хто МИ в мережі MAVLink */
#define GCS_COMPID MAV_COMP_ID_MISSIONPLANNER

double now_s(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec / 1e9;
}

static void send_message(DroneLink *link, const mavlink_message_t *msg)
{
    uint8_t buf[MAVLINK_MAX_PACKET_LEN];
    uint16_t len = mavlink_msg_to_send_buffer(buf, msg);
    if (link->sock >= 0 && send(link->sock, buf, len, 0) < 0 && errno != EAGAIN && errno != EWOULDBLOCK) {
        close(link->sock);                         /* справжня помилка (EAGAIN = буфер повний, не страшно) */
        link->sock = -1;
    }
}

static void handle_message(DroneLink *link, const mavlink_message_t *msg)
{
    if (msg->msgid == MAVLINK_MSG_ID_HEARTBEAT) {
        mavlink_heartbeat_t hb;
        mavlink_msg_heartbeat_decode(msg, &hb);
        if (hb.type == MAV_TYPE_GCS || hb.autopilot == MAV_AUTOPILOT_INVALID) {
            return;                                /* це інша наземна станція, не дрон */
        }
        if (!link->heartbeat_seen) {
            link->heartbeat_seen = true;
            link->target_system = msg->sysid;
            link->target_component = msg->compid;
        }
        if (msg->sysid == link->target_system) {
            link->armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;
            link->custom_mode = hb.custom_mode;
        }
        return;
    }
    if (!link->heartbeat_seen || msg->sysid != link->target_system) {
        return;
    }
    switch (msg->msgid) {
    case MAVLINK_MSG_ID_GLOBAL_POSITION_INT: {
        mavlink_global_position_int_t pos;
        mavlink_msg_global_position_int_decode(msg, &pos);
        if (pos.lat != 0 || pos.lon != 0) {
            link->lat = pos.lat / 1e7;
            link->lon = pos.lon / 1e7;
            link->position_ok = true;
        }
        link->relative_alt_m = (float)pos.relative_alt / 1000.0f;
        break;
    }
    case MAVLINK_MSG_ID_SYS_STATUS: {
        mavlink_sys_status_t st;
        mavlink_msg_sys_status_decode(msg, &st);
        link->battery_percent = st.battery_remaining;
        break;
    }
    case MAVLINK_MSG_ID_COMMAND_ACK: {
        mavlink_command_ack_t ack;
        mavlink_msg_command_ack_decode(msg, &ack);
        link->ack_command = ack.command;
        link->ack_result = ack.result;
        link->ack_new = true;
        break;
    }
    case MAVLINK_MSG_ID_STATUSTEXT: {
        mavlink_statustext_t st;
        mavlink_msg_statustext_decode(msg, &st);
        if (st.severity <= MAV_SEVERITY_WARNING) {
            char text[sizeof(st.text) + 1];
            memcpy(text, st.text, sizeof(st.text));
            text[sizeof(st.text)] = '\0';
            printf("Автопілот: %s\n", text);
        }
        break;
    }
    default:
        break;
    }
}

bool link_receive(DroneLink *link)
{
    while (link->sock >= 0) {
        uint8_t buf[512];
        ssize_t n = recv(link->sock, buf, sizeof(buf), 0);   /* сокет неблокуючий: не чекає */
        if (n == 0) {
            close(link->sock);                     /* автопілот закрив з'єднання */
            link->sock = -1;
            break;
        }
        if (n < 0) {
            break;                                 /* даних поки немає */
        }
        for (ssize_t i = 0; i < n; i++) {
            mavlink_message_t msg;
            mavlink_status_t status;
            if (mavlink_parse_char(MAVLINK_COMM_0, buf[i], &msg, &status)) {
                handle_message(link, &msg);
            }
        }
    }
    return link->sock >= 0;
}

bool link_connect(DroneLink *link, const char *host, int port, double timeout_s)
{
    memset(link, 0, sizeof(*link));
    link->sock = -1;
    link->battery_percent = -1;
    signal(SIGPIPE, SIG_IGN);

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    if (inet_pton(AF_INET, host, &addr.sin_addr) != 1) {
        return false;
    }
    double deadline = now_s() + timeout_s;
    while (link->sock < 0 && now_s() < deadline) {
        int s = socket(AF_INET, SOCK_STREAM, 0);
        if (s >= 0 && connect(s, (struct sockaddr *)&addr, sizeof(addr)) == 0) {
            fcntl(s, F_SETFL, fcntl(s, F_GETFL) | O_NONBLOCK);   /* recv() більше ніколи не чекає */
            link->sock = s;
            break;
        }
        if (s >= 0) {
            close(s);
        }
        struct timespec one = {1, 0};
        nanosleep(&one, NULL);
    }
    double last_hb = 0;
    while (link->sock >= 0 && !link->heartbeat_seen && now_s() < deadline) {
        if (now_s() - last_hb >= 1.0) {
            link_send_heartbeat(link);
            last_hb = now_s();
        }
        struct pollfd p = {link->sock, POLLIN, 0};
        poll(&p, 1, 100);
        link_receive(link);
    }
    return link->heartbeat_seen;
}

void link_send_heartbeat(DroneLink *link)
{
    mavlink_message_t msg;
    mavlink_msg_heartbeat_pack(GCS_SYSID, GCS_COMPID, &msg, MAV_TYPE_GCS, MAV_AUTOPILOT_INVALID, 0, 0,
                               MAV_STATE_ACTIVE);
    send_message(link, &msg);
}

void link_send_command(DroneLink *link, uint16_t command, float p1, float p2, float p7)
{
    mavlink_message_t msg;
    mavlink_msg_command_long_pack(GCS_SYSID, GCS_COMPID, &msg, link->target_system, link->target_component,
                                  command, 0, p1, p2, 0, 0, 0, 0, p7);
    send_message(link, &msg);
}

void link_send_set_mode(DroneLink *link, uint32_t mode)
{
    link_send_command(link, MAV_CMD_DO_SET_MODE, MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, (float)mode, 0);
}

void link_send_goto(DroneLink *link, double lat, double lon, float relative_alt_m)
{
    const uint16_t POSITION_ONLY = 0x0FF8;        /* беремо тільки lat, lon, alt */
    mavlink_message_t msg;
    mavlink_msg_set_position_target_global_int_pack(
        GCS_SYSID, GCS_COMPID, &msg, 0, link->target_system, link->target_component,
        MAV_FRAME_GLOBAL_RELATIVE_ALT_INT, POSITION_ONLY, (int32_t)lround(lat * 1e7), (int32_t)lround(lon * 1e7),
        relative_alt_m, 0, 0, 0, 0, 0, 0, 0, 0);
    send_message(link, &msg);
}

void link_request_rate(DroneLink *link, uint32_t msg_id, float rate_hz)
{
    link_send_command(link, MAV_CMD_SET_MESSAGE_INTERVAL, (float)msg_id, 1e6f / rate_hz, 0);
}

const char *link_mode_name(uint32_t mode)
{
    switch (mode) {
    case 0: return "Stabilize";
    case 2: return "AltHold";
    case 3: return "Auto";
    case 4: return "Guided";
    case 5: return "Loiter";
    case 6: return "RTL";
    case 9: return "Land";
    case 16: return "PosHold";
    default: return "Unknown";
    }
}

const char *link_result_name(uint8_t result)
{
    switch (result) {
    case MAV_RESULT_ACCEPTED: return "прийнято";
    case MAV_RESULT_TEMPORARILY_REJECTED: return "тимчасово відхилено";
    case MAV_RESULT_DENIED: return "заборонено";
    case MAV_RESULT_UNSUPPORTED: return "не підтримується";
    case MAV_RESULT_FAILED: return "не вдалося";
    default: return "інша відповідь";
    }
}
