/* drone.h — спільні «цеглинки» польоту поверх mav_link (уроки 4–9 і проєкти).
 *
 * Структура Drone зберігає ОСТАННІЙ відомий стан апарата, який ми зібрали з
 * повідомлень MAVLink: HEARTBEAT (режим, ARM), GLOBAL_POSITION_INT (позиція),
 * SYS_STATUS (батарея), GPS_RAW_INT (супутники), COMMAND_ACK, PARAM_VALUE, STATUSTEXT.
 *
 * Головне правило: стан оновлюється лише тоді, коли ми читаємо повідомлення
 * (drone_poll / drone_spin). Замість sleep() у програмах — drone_spin(&d, мс):
 * він і чекає, і обробляє все, що прийшло за цей час.
 */
#ifndef DRONE_H
#define DRONE_H

#include <stdbool.h>
#include <stdint.h>

#include "geo.h"
#include "mav_link.h"

/* Номери режимів ArduCopter (поле custom_mode у HEARTBEAT). */
enum CopterMode {
    COPTER_STABILIZE = 0,
    COPTER_ALT_HOLD = 2,
    COPTER_AUTO = 3,
    COPTER_GUIDED = 4,
    COPTER_LOITER = 5,
    COPTER_RTL = 6,
    COPTER_LAND = 9,
    COPTER_POSHOLD = 16,
    COPTER_SMART_RTL = 21
};

typedef struct {
    MavLink *link;
    bool print_text;            /* друкувати STATUSTEXT від автопілота */

    /* HEARTBEAT автопілота */
    bool have_heartbeat;
    uint64_t last_hb_ms;
    uint8_t base_mode;
    uint32_t custom_mode;
    uint8_t system_status;
    bool armed;

    /* GLOBAL_POSITION_INT */
    bool have_position;         /* true лише коли EKF дав справжні координати (не 0,0) */
    uint64_t last_pos_ms;
    LatLon pos;
    double alt_amsl_m;          /* над рівнем моря */
    double rel_alt_m;           /* над домом */
    double vn_m_s, ve_m_s, vd_m_s;  /* швидкість: північ, схід, ВНИЗ */
    double heading_deg;

    /* SYS_STATUS: battery_remaining = -1, якщо автопілот не знає заряду */
    bool have_battery;
    int battery_percent;
    double battery_v;

    /* GPS_RAW_INT */
    uint8_t gps_fix;            /* 0-1 немає, 2 — 2D, 3 — 3D, 4+ — DGPS/RTK */
    uint8_t satellites;

    /* Дім: позиція в момент ARM або з HOME_POSITION */
    bool have_home;
    LatLon home;
    double home_amsl_m;

    /* Відповідь на команду, яку ми зараз чекаємо */
    uint16_t ack_command;
    bool ack_received;
    uint8_t ack_result;

    /* Останній PARAM_VALUE (param_id перетворено на звичайний рядок з '\0') */
    char param_name[17];
    float param_value;
    uint8_t param_type;
    bool param_received;

    char last_text[51];         /* останній STATUSTEXT */
} Drone;

void drone_init(Drone *d, MavLink *link);

/* Прочитати одне повідомлення (до timeout_ms) і оновити стан. 1 / 0 (тайм-аут) / -1 (зв'язок розірвано). */
int drone_poll(Drone *d, int timeout_ms);

/* Обробляти повідомлення протягом ms мілісекунд. false — зв'язок розірвано. */
bool drone_spin(Drone *d, int ms);

/* Чекати HEARTBEAT від автопілота. */
bool drone_wait_heartbeat(Drone *d, int timeout_ms);

/* Чи був HEARTBEAT за останні 3 секунди. */
bool drone_link_ok(const Drone *d);

/* COMMAND_LONG з очікуванням COMMAND_ACK (до 3 спроб).
 * Повертає MAV_RESULT (0 = MAV_RESULT_ACCEPTED) або -1, якщо відповіді немає. */
int drone_command(Drone *d, uint16_t command, float p1, float p2, float p3, float p4,
                  float p5, float p6, float p7, int timeout_ms);

/* Попросити автопілот надсилати повідомлення msgid з частотою rate_hz. */
bool drone_request_interval(Drone *d, uint32_t msgid, double rate_hz);

/* Типовий набір: позиція 4 Гц, батарея 1 Гц, GPS 1 Гц, дім раз на 5 с. */
void drone_request_default_streams(Drone *d);

/* Перемкнути режим (MAV_CMD_DO_SET_MODE) і дочекатися його в HEARTBEAT. */
bool drone_set_mode(Drone *d, uint32_t mode, int timeout_ms);

/* Чекати, поки EKF дасть позицію. */
bool drone_wait_position(Drone *d, int timeout_s);

/* ARM з повторами (EKF «прогрівається»). Запам'ятовує дім. */
bool drone_arm(Drone *d, int attempts, int pause_ms);

/* Зліт у GUIDED на alt_m над домом і очікування 95 % висоти. */
bool drone_takeoff(Drone *d, float alt_m, int timeout_s);

/* Надіслати ціль SET_POSITION_TARGET_GLOBAL_INT (висота над домом). */
bool drone_send_goto(Drone *d, LatLon target, float rel_alt_m);

/* Політ у точку і очікування, поки відстань стане меншою за radius_m. */
bool drone_goto(Drone *d, LatLon target, float rel_alt_m, double radius_m, int timeout_s);

/* Чекати посадки й DISARM (друкує висоту раз на секунду). */
bool drone_wait_disarmed(Drone *d, int timeout_s);

/* Параметри: PARAM_REQUEST_READ / PARAM_SET -> PARAM_VALUE. */
bool drone_param_get(Drone *d, const char *name, float *value, int timeout_ms);
bool drone_param_set(Drone *d, const char *name, float value, int timeout_ms);

/* Назва режиму ArduCopter за номером ("GUIDED", "RTL" ...) або "UNKNOWN". */
const char *copter_mode_name(uint32_t mode);

/* Назва результату команди (MAV_RESULT) або "немає відповіді" для -1. */
const char *mav_result_name(int result);

/* Відстань від дому, м (або -1, якщо дому чи позиції ще немає). */
double drone_distance_from_home(const Drone *d);

#endif /* DRONE_H */
