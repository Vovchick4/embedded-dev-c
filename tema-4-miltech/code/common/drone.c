/* drone.c — реалізація drone.h. Кожна функція: надіслати команду -> чекати
 * підтвердження -> перевірити результат телеметрією -> завжди з тайм-аутом. */
#include "drone.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

const char *copter_mode_name(uint32_t mode)
{
    switch (mode) {
    case COPTER_STABILIZE: return "STABILIZE";
    case COPTER_ALT_HOLD: return "ALT_HOLD";
    case COPTER_AUTO: return "AUTO";
    case COPTER_GUIDED: return "GUIDED";
    case COPTER_LOITER: return "LOITER";
    case COPTER_RTL: return "RTL";
    case COPTER_LAND: return "LAND";
    case COPTER_POSHOLD: return "POSHOLD";
    case COPTER_SMART_RTL: return "SMART_RTL";
    default: return "UNKNOWN";
    }
}

const char *mav_result_name(int result)
{
    switch (result) {
    case MAV_RESULT_ACCEPTED: return "ACCEPTED";
    case MAV_RESULT_TEMPORARILY_REJECTED: return "TEMPORARILY_REJECTED";
    case MAV_RESULT_DENIED: return "DENIED";
    case MAV_RESULT_UNSUPPORTED: return "UNSUPPORTED";
    case MAV_RESULT_FAILED: return "FAILED";
    case MAV_RESULT_IN_PROGRESS: return "IN_PROGRESS";
    case -1: return "немає відповіді";
    default: return "інший код";
    }
}

void drone_init(Drone *d, MavLink *link)
{
    memset(d, 0, sizeof(*d));
    d->link = link;
    d->print_text = true;
    d->battery_percent = -1;
}

/* Чи це повідомлення від нашого автопілота (а не від іншої GCS чи камери)? */
static bool from_autopilot(const Drone *d, const mavlink_message_t *msg)
{
    return msg->sysid == d->link->target_sysid && msg->compid == d->link->target_compid;
}

static void handle_heartbeat(Drone *d, const mavlink_message_t *msg)
{
    mavlink_heartbeat_t hb;
    mavlink_msg_heartbeat_decode(msg, &hb);
    /* HEARTBEAT шлють усі: GCS, камери, бортові комп'ютери. Нам потрібен саме автопілот. */
    if (hb.type == MAV_TYPE_GCS || hb.autopilot == MAV_AUTOPILOT_INVALID) {
        return;
    }
    if (!d->have_heartbeat) {
        d->link->target_sysid = (uint8_t)msg->sysid;   /* запам'ятали, кому слати команди */
        d->link->target_compid = msg->compid;
    }
    if (!from_autopilot(d, msg)) {
        return;
    }
    d->have_heartbeat = true;
    d->last_hb_ms = mav_now_ms();
    d->base_mode = hb.base_mode;
    d->custom_mode = hb.custom_mode;
    d->system_status = hb.system_status;
    d->armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;
}

static void handle_message(Drone *d, const mavlink_message_t *msg)
{
    if (msg->msgid == MAVLINK_MSG_ID_HEARTBEAT) {
        handle_heartbeat(d, msg);
        return;
    }
    if (!from_autopilot(d, msg)) {
        return;
    }
    switch (msg->msgid) {
    case MAVLINK_MSG_ID_GLOBAL_POSITION_INT: {
        mavlink_global_position_int_t p;
        mavlink_msg_global_position_int_decode(msg, &p);
        if (p.lat == 0 && p.lon == 0) {
            break;               /* EKF ще не знає, де ми: ArduPilot шле нулі */
        }
        d->have_position = true;
        d->last_pos_ms = mav_now_ms();
        d->pos.lat_deg = p.lat / 1e7;
        d->pos.lon_deg = p.lon / 1e7;
        d->alt_amsl_m = p.alt / 1000.0;          /* мм -> м */
        d->rel_alt_m = p.relative_alt / 1000.0;
        d->vn_m_s = p.vx / 100.0;                /* см/с -> м/с */
        d->ve_m_s = p.vy / 100.0;
        d->vd_m_s = p.vz / 100.0;
        d->heading_deg = (p.hdg == UINT16_MAX) ? -1.0 : p.hdg / 100.0;
        break;
    }
    case MAVLINK_MSG_ID_SYS_STATUS: {
        mavlink_sys_status_t s;
        mavlink_msg_sys_status_decode(msg, &s);
        d->have_battery = true;
        d->battery_percent = s.battery_remaining;   /* -1 = невідомо */
        d->battery_v = (s.voltage_battery == UINT16_MAX) ? -1.0 : s.voltage_battery / 1000.0;
        break;
    }
    case MAVLINK_MSG_ID_GPS_RAW_INT: {
        mavlink_gps_raw_int_t g;
        mavlink_msg_gps_raw_int_decode(msg, &g);
        d->gps_fix = g.fix_type;
        d->satellites = g.satellites_visible;
        break;
    }
    case MAVLINK_MSG_ID_HOME_POSITION: {
        mavlink_home_position_t h;
        mavlink_msg_home_position_decode(msg, &h);
        d->have_home = true;
        d->home.lat_deg = h.latitude / 1e7;
        d->home.lon_deg = h.longitude / 1e7;
        d->home_amsl_m = h.altitude / 1000.0;
        break;
    }
    case MAVLINK_MSG_ID_COMMAND_ACK: {
        mavlink_command_ack_t a;
        mavlink_msg_command_ack_decode(msg, &a);
        if (a.command == d->ack_command) {
            d->ack_received = true;
            d->ack_result = a.result;
        }
        break;
    }
    case MAVLINK_MSG_ID_PARAM_VALUE: {
        mavlink_param_value_t pv;
        mavlink_msg_param_value_decode(msg, &pv);
        /* param_id — рівно 16 байтів БЕЗ гарантованого '\0' (якщо ім'я довжиною 16).
         * Тому копіюємо в буфер на 17 і самі ставимо кінець рядка. */
        memcpy(d->param_name, pv.param_id, 16);
        d->param_name[16] = '\0';
        d->param_value = pv.param_value;
        d->param_type = pv.param_type;
        d->param_received = true;
        break;
    }
    case MAVLINK_MSG_ID_STATUSTEXT: {
        mavlink_statustext_t t;
        mavlink_msg_statustext_decode(msg, &t);
        memcpy(d->last_text, t.text, 50);        /* та сама історія: 50 байтів без '\0' */
        d->last_text[50] = '\0';
        if (d->print_text) {
            printf("  [автопілот] %s\n", d->last_text);
        }
        break;
    }
    default:
        break;
    }
}

int drone_poll(Drone *d, int timeout_ms)
{
    mavlink_message_t msg;
    int rc = mav_recv(d->link, &msg, timeout_ms);
    if (rc == 1) {
        handle_message(d, &msg);
    }
    return rc;
}

bool drone_spin(Drone *d, int ms)
{
    uint64_t end = mav_now_ms() + (uint64_t)ms;
    for (;;) {
        uint64_t now = mav_now_ms();
        if (now >= end) {
            return true;
        }
        if (drone_poll(d, (int)(end - now)) < 0) {
            return false;
        }
    }
}

bool drone_wait_heartbeat(Drone *d, int timeout_ms)
{
    uint64_t end = mav_now_ms() + (uint64_t)timeout_ms;
    while (!d->have_heartbeat && mav_now_ms() < end) {
        if (drone_poll(d, 100) < 0) {
            return false;
        }
    }
    return d->have_heartbeat;
}

bool drone_link_ok(const Drone *d)
{
    return d->have_heartbeat && mav_now_ms() - d->last_hb_ms < 3000;
}

int drone_command(Drone *d, uint16_t command, float p1, float p2, float p3, float p4,
                  float p5, float p6, float p7, int timeout_ms)
{
    for (uint8_t confirmation = 0; confirmation < 3; confirmation++) {
        mavlink_message_t msg;
        mavlink_msg_command_long_pack(d->link->sysid, d->link->compid, &msg,
                                      d->link->target_sysid, d->link->target_compid,
                                      command, confirmation, p1, p2, p3, p4, p5, p6, p7);
        d->ack_command = command;
        d->ack_received = false;
        if (mav_send(d->link, &msg) != 0) {
            return -1;
        }
        uint64_t end = mav_now_ms() + (uint64_t)timeout_ms;
        while (!d->ack_received && mav_now_ms() < end) {
            if (drone_poll(d, 50) < 0) {
                return -1;
            }
        }
        if (d->ack_received) {
            return d->ack_result;
        }
        /* Відповіді немає (пакет загубився?) — повторюємо з confirmation + 1 */
    }
    return -1;
}

bool drone_request_interval(Drone *d, uint32_t msgid, double rate_hz)
{
    /* param1 — номер повідомлення, param2 — інтервал у МІКРОСЕКУНДАХ (-1 = вимкнути) */
    float interval_us = rate_hz > 0 ? (float)(1e6 / rate_hz) : -1.0f;
    int r = drone_command(d, MAV_CMD_SET_MESSAGE_INTERVAL, (float)msgid, interval_us,
                          0, 0, 0, 0, 0, 1000);
    return r == MAV_RESULT_ACCEPTED;
}

void drone_request_default_streams(Drone *d)
{
    bool ok = drone_request_interval(d, MAVLINK_MSG_ID_GLOBAL_POSITION_INT, 4.0);
    ok = drone_request_interval(d, MAVLINK_MSG_ID_SYS_STATUS, 1.0) && ok;
    ok = drone_request_interval(d, MAVLINK_MSG_ID_GPS_RAW_INT, 1.0) && ok;
    drone_request_interval(d, MAVLINK_MSG_ID_HOME_POSITION, 0.2);  /* не всі автопілоти шлють */
    if (!ok) {
        printf("Увага: автопілот не підтвердив частоту повідомлень\n");
    }
}

bool drone_set_mode(Drone *d, uint32_t mode, int timeout_ms)
{
    /* param1 = «номер режиму в custom_mode», param2 = сам номер режиму ArduCopter */
    int r = drone_command(d, MAV_CMD_DO_SET_MODE, MAV_MODE_FLAG_CUSTOM_MODE_ENABLED,
                          (float)mode, 0, 0, 0, 0, 0, 1000);
    if (r != MAV_RESULT_ACCEPTED) {
        printf("Режим %s: відмова (%s)\n", copter_mode_name(mode), mav_result_name(r));
        return false;
    }
    /* ACK — «команду прийнято». Переконуємось, що режим справді змінився. */
    uint64_t end = mav_now_ms() + (uint64_t)timeout_ms;
    while (mav_now_ms() < end) {
        if (d->custom_mode == mode) {
            return true;
        }
        if (drone_poll(d, 100) < 0) {
            return false;
        }
    }
    return d->custom_mode == mode;
}

bool drone_wait_position(Drone *d, int timeout_s)
{
    uint64_t end = mav_now_ms() + (uint64_t)timeout_s * 1000u;
    while (!d->have_position && mav_now_ms() < end) {
        if (drone_poll(d, 100) < 0) {
            return false;
        }
    }
    return d->have_position;
}

bool drone_arm(Drone *d, int attempts, int pause_ms)
{
    for (int i = 1; i <= attempts; i++) {
        int r = drone_command(d, MAV_CMD_COMPONENT_ARM_DISARM, 1, 0, 0, 0, 0, 0, 0, 1500);
        if (r == MAV_RESULT_ACCEPTED) {
            uint64_t end = mav_now_ms() + 2000;      /* ARM має з'явитися в HEARTBEAT */
            while (!d->armed && mav_now_ms() < end) {
                if (drone_poll(d, 100) < 0) {
                    return false;
                }
            }
            if (d->armed) {
                printf("ARM: успішно (спроба %d)\n", i);
                d->have_home = true;                 /* ArduPilot ставить дім у місці ARM */
                d->home = d->pos;
                d->home_amsl_m = d->alt_amsl_m;
                return true;
            }
        }
        printf("ARM: відмова (%s), спроба %d/%d\n", mav_result_name(r), i, attempts);
        if (i < attempts && !drone_spin(d, pause_ms)) {
            return false;
        }
    }
    return false;
}

bool drone_takeoff(Drone *d, float alt_m, int timeout_s)
{
    int r = drone_command(d, MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, alt_m, 1500);
    if (r != MAV_RESULT_ACCEPTED) {
        printf("TAKEOFF: відмова (%s). Режим GUIDED? Мотори увімкнено?\n", mav_result_name(r));
        return false;
    }
    printf("Злітаю на %.1f м ...\n", alt_m);
    for (int s = 0; s < timeout_s; s++) {
        printf("  висота %.1f м\n", d->rel_alt_m);
        if (d->rel_alt_m >= alt_m * 0.95) {
            printf("Висоту %.1f м досягнуто.\n", alt_m);
            return true;
        }
        if (!d->armed) {
            printf("Мотори вимкнулися під час зльоту!\n");
            return false;
        }
        if (!drone_spin(d, 1000)) {
            return false;
        }
    }
    printf("Не набрали висоту за %d с\n", timeout_s);
    return false;
}

bool drone_send_goto(Drone *d, LatLon target, float rel_alt_m)
{
    /* Беремо ЛИШЕ позицію: ігноруємо швидкості, прискорення, курс і швидкість курсу. */
    uint16_t type_mask = POSITION_TARGET_TYPEMASK_VX_IGNORE | POSITION_TARGET_TYPEMASK_VY_IGNORE |
                         POSITION_TARGET_TYPEMASK_VZ_IGNORE | POSITION_TARGET_TYPEMASK_AX_IGNORE |
                         POSITION_TARGET_TYPEMASK_AY_IGNORE | POSITION_TARGET_TYPEMASK_AZ_IGNORE |
                         POSITION_TARGET_TYPEMASK_YAW_IGNORE | POSITION_TARGET_TYPEMASK_YAW_RATE_IGNORE;
    mavlink_message_t msg;
    mavlink_msg_set_position_target_global_int_pack(
        d->link->sysid, d->link->compid, &msg,
        0,                                     /* time_boot_ms: не використовується */
        d->link->target_sysid, d->link->target_compid,
        MAV_FRAME_GLOBAL_RELATIVE_ALT_INT,     /* висота — над ДОМОМ, lat/lon — * 1e7 */
        type_mask,
        geo_deg_to_e7(target.lat_deg), geo_deg_to_e7(target.lon_deg), rel_alt_m,
        0, 0, 0, 0, 0, 0, 0, 0);
    return mav_send(d->link, &msg) == 0;
}

bool drone_goto(Drone *d, LatLon target, float rel_alt_m, double radius_m, int timeout_s)
{
    if (!drone_send_goto(d, target, rel_alt_m)) {
        return false;
    }
    for (int s = 0; s < timeout_s; s++) {
        double dist = geo_distance_m(d->pos, target);
        printf("  до точки %.1f м, висота %.1f м\n", dist, d->rel_alt_m);
        if (dist <= radius_m) {
            return true;
        }
        if (d->custom_mode != COPTER_GUIDED) {
            printf("Режим змінився на %s — політ до точки перервано\n",
                   copter_mode_name(d->custom_mode));
            return false;
        }
        if (!drone_spin(d, 1000)) {
            return false;
        }
    }
    printf("Не долетіли за %d с\n", timeout_s);
    return false;
}

bool drone_wait_disarmed(Drone *d, int timeout_s)
{
    for (int s = 0; s < timeout_s; s++) {
        if (!d->armed) {
            printf("Мотори вимкнено (DISARM).\n");
            return true;
        }
        printf("  висота %.1f м, режим %s\n", d->rel_alt_m, copter_mode_name(d->custom_mode));
        if (!drone_spin(d, 1000)) {
            return false;
        }
    }
    printf("Не дочекалися DISARM за %d с\n", timeout_s);
    return false;
}

/* Покласти ім'я параметра в param_id[16]: не довше 16 символів, решта — нулі. */
static bool fill_param_id(char id[16], const char *name)
{
    size_t len = strlen(name);
    if (len == 0 || len > 16) {
        return false;
    }
    memset(id, 0, 16);
    memcpy(id, name, len);       /* якщо len == 16 — '\0' не влізе, і це нормально */
    return true;
}

bool drone_param_get(Drone *d, const char *name, float *value, int timeout_ms)
{
    char id[16];
    if (!fill_param_id(id, name)) {
        return false;
    }
    for (int attempt = 0; attempt < 2; attempt++) {
        mavlink_message_t msg;
        /* param_index = -1: шукати за іменем, а не за номером */
        mavlink_msg_param_request_read_pack(d->link->sysid, d->link->compid, &msg,
                                            d->link->target_sysid, d->link->target_compid,
                                            id, -1);
        d->param_received = false;
        if (mav_send(d->link, &msg) != 0) {
            return false;
        }
        uint64_t end = mav_now_ms() + (uint64_t)timeout_ms;
        while (mav_now_ms() < end) {
            if (drone_poll(d, 50) < 0) {
                return false;
            }
            /* Може прийти PARAM_VALUE іншого параметра (наприклад, для Mission Planner) */
            if (d->param_received && strcmp(d->param_name, name) == 0) {
                *value = d->param_value;
                return true;
            }
        }
    }
    return false;
}

bool drone_param_set(Drone *d, const char *name, float value, int timeout_ms)
{
    float old_value = 0.0f;
    char id[16];
    /* Спершу читаємо: так дізнаємося тип параметра і що він узагалі існує */
    if (!fill_param_id(id, name) || !drone_param_get(d, name, &old_value, timeout_ms)) {
        return false;
    }
    uint8_t type = d->param_type;
    for (int attempt = 0; attempt < 2; attempt++) {
        mavlink_message_t msg;
        mavlink_msg_param_set_pack(d->link->sysid, d->link->compid, &msg,
                                   d->link->target_sysid, d->link->target_compid,
                                   id, value, type);
        d->param_received = false;
        if (mav_send(d->link, &msg) != 0) {
            return false;
        }
        /* Автопілот відповідає PARAM_VALUE з новим значенням — це і є підтвердження */
        uint64_t end = mav_now_ms() + (uint64_t)timeout_ms;
        while (mav_now_ms() < end) {
            if (drone_poll(d, 50) < 0) {
                return false;
            }
            if (d->param_received && strcmp(d->param_name, name) == 0 &&
                fabsf(d->param_value - value) < 1e-3f) {
                return true;
            }
        }
    }
    return false;
}

double drone_distance_from_home(const Drone *d)
{
    if (!d->have_home || !d->have_position) {
        return -1.0;
    }
    return geo_distance_m(d->home, d->pos);
}
