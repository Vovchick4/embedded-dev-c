/* Урок 6 (опція). Завантажити місію в автопілот протоколом місій MAVLink.
 *
 *   ./lesson06_mission_upload                 — лише завантажити місію-квадрат
 *   ./lesson06_mission_upload --start         — завантажити й виконати в режимі AUTO
 *   ./lesson06_mission_upload --start tcp:127.0.0.1:5762
 *
 * Обмін (ми — GCS, автопілот — AP):
 *   GCS -> MISSION_COUNT(n)
 *   AP  -> MISSION_REQUEST_INT(0)    GCS -> MISSION_ITEM_INT(0)
 *   AP  -> MISSION_REQUEST_INT(1)    GCS -> MISSION_ITEM_INT(1)
 *   ...
 *   AP  -> MISSION_ACK(MAV_MISSION_ACCEPTED)
 * Автопілот сам просить пункти по черзі; якщо пакет загубився — попросить ще раз.
 *
 * Імітатор курсу (fake_autopilot.py) протоколу місій НЕ має — перевіряй у SITL.
 * ТІЛЬКИ ДЛЯ SITL.
 */
#include <stdio.h>
#include <string.h>

#include "drone.h"

#define MISSION_MAX 16
#define ALT_M 15.0f

typedef struct {
    uint16_t command;   /* MAV_CMD_NAV_WAYPOINT, MAV_CMD_NAV_TAKEOFF ... */
    LatLon pos;
    float alt_m;        /* над домом (frame MAV_FRAME_GLOBAL_RELATIVE_ALT_INT) */
} MissionItem;

static void send_item(Drone *d, const MissionItem *items, uint16_t seq)
{
    const MissionItem *it = &items[seq];
    mavlink_message_t msg;
    mavlink_msg_mission_item_int_pack(
        d->link->sysid, d->link->compid, &msg,
        d->link->target_sysid, d->link->target_compid,
        seq, MAV_FRAME_GLOBAL_RELATIVE_ALT_INT, it->command,
        0,                  /* current: 0 */
        1,                  /* autocontinue: після пункту — до наступного */
        0, 0, 0, 0,         /* param1..4: для WAYPOINT — затримка, радіус ... (0 = типові) */
        geo_deg_to_e7(it->pos.lat_deg), geo_deg_to_e7(it->pos.lon_deg), it->alt_m,
        MAV_MISSION_TYPE_MISSION);
    mav_send(d->link, &msg);
    printf("  -> MISSION_ITEM_INT %u (команда %u)\n", seq, it->command);
}

/* Повертає true, якщо автопілот відповів MISSION_ACK з MAV_MISSION_ACCEPTED. */
static bool upload_mission(Drone *d, const MissionItem *items, uint16_t count)
{
    mavlink_message_t msg;
    for (int attempt = 1; attempt <= 3; attempt++) {
        mavlink_msg_mission_count_pack(d->link->sysid, d->link->compid, &msg,
                                       d->link->target_sysid, d->link->target_compid,
                                       count, MAV_MISSION_TYPE_MISSION, 0);
        mav_send(d->link, &msg);
        printf("-> MISSION_COUNT %u (спроба %d)\n", count, attempt);

        uint64_t last_activity = mav_now_ms();
        bool got_request = false;
        while (mav_now_ms() - last_activity < 3000) {
            mavlink_message_t in;
            int rc = mav_recv(d->link, &in, 100);
            if (rc < 0) {
                return false;
            }
            if (rc == 0 || in.sysid != d->link->target_sysid) {
                continue;
            }
            uint16_t seq = UINT16_MAX;
            if (in.msgid == MAVLINK_MSG_ID_MISSION_REQUEST_INT) {
                seq = mavlink_msg_mission_request_int_get_seq(&in);
            } else if (in.msgid == MAVLINK_MSG_ID_MISSION_REQUEST) {
                seq = mavlink_msg_mission_request_get_seq(&in);   /* старий варіант запиту */
            } else if (in.msgid == MAVLINK_MSG_ID_MISSION_ACK) {
                uint8_t type = mavlink_msg_mission_ack_get_type(&in);
                printf("<- MISSION_ACK, результат %u%s\n", type,
                       type == MAV_MISSION_ACCEPTED ? " (ACCEPTED)" : "");
                return type == MAV_MISSION_ACCEPTED;
            } else {
                continue;
            }
            got_request = true;
            last_activity = mav_now_ms();
            printf("<- запит пункту %u\n", seq);
            if (seq < count) {
                send_item(d, items, seq);
            }
        }
        if (got_request) {
            printf("Автопілот замовк посеред обміну.\n");
            return false;
        }
    }
    printf("Немає MISSION_REQUEST: автопілот не підтримує протокол місій "
           "(імітатор курсу його не має — перевір у SITL).\n");
    return false;
}

int main(int argc, char **argv)
{
    bool start = false;
    const char *url = MAV_LINK_DEFAULT_URL;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--start") == 0) {
            start = true;
        } else {
            url = argv[i];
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

    /* Пункт 0 в ArduPilot — це дім (автопілот його перезапише), далі — наш план */
    LatLon here = d.pos;
    MissionItem items[MISSION_MAX];
    uint16_t n = 0;
    items[n++] = (MissionItem){MAV_CMD_NAV_WAYPOINT, here, 0.0f};          /* 0: дім */
    items[n++] = (MissionItem){MAV_CMD_NAV_TAKEOFF, here, ALT_M};         /* 1: зліт */
    items[n++] = (MissionItem){MAV_CMD_NAV_WAYPOINT, geo_offset_m(here, 20, -20), ALT_M};
    items[n++] = (MissionItem){MAV_CMD_NAV_WAYPOINT, geo_offset_m(here, 20, 20), ALT_M};
    items[n++] = (MissionItem){MAV_CMD_NAV_WAYPOINT, geo_offset_m(here, -20, 20), ALT_M};
    items[n++] = (MissionItem){MAV_CMD_NAV_WAYPOINT, geo_offset_m(here, -20, -20), ALT_M};
    items[n++] = (MissionItem){MAV_CMD_NAV_RETURN_TO_LAUNCH, here, 0.0f}; /* 6: додому */

    if (!upload_mission(&d, items, n)) {
        printf("Місію не завантажено.\n");
        return 1;
    }
    printf("Місію з %u пунктів завантажено. Її видно в GCS (Flight Plan -> Read).\n", n);
    if (!start) {
        mav_close(&link);
        return 0;
    }

    /* Старт: ARM у GUIDED, потім AUTO і MAV_CMD_MISSION_START (ArduCopter не дає ARM в AUTO) */
    if (!drone_set_mode(&d, COPTER_GUIDED, 3000) || !drone_arm(&d, 10, 3000) ||
        !drone_set_mode(&d, COPTER_AUTO, 3000)) {
        printf("Не вдалося стартувати місію.\n");
        return 1;
    }
    int r = drone_command(&d, MAV_CMD_MISSION_START, 0, 0, 0, 0, 0, 0, 0, 1500);
    printf("MISSION_START: %s\n", mav_result_name(r));
    bool ok = drone_wait_disarmed(&d, 300);
    mav_close(&link);
    return ok ? 0 : 1;
}
