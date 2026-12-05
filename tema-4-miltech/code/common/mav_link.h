/* mav_link.h — канал MAVLink: TCP (SITL) або serial (реальний дрон, Raspberry Pi).
 *
 * Один і той самий код програми працює і з симулятором, і з польотним контролером:
 *   "tcp:127.0.0.1:5762"          — ArduPilot SITL, порт SERIAL1 (уроки 3–9)
 *   "serial:/dev/ttyAMA0:921600"  — UART Raspberry Pi -> TELEM2 контролера (урок 8)
 *   "serial:/dev/ttyACM0:115200"  — USB-кабель до контролера (швидкість для USB не важлива)
 *   "serial:/dev/ttyUSB0:57600"   — SiK-модем телеметрії біля ноутбука
 *
 * Модуль приховує різницю між сокетом і serial-портом: назовні — лише «надіслати
 * повідомлення» і «отримати повідомлення з тайм-аутом». Розбір байтів робить
 * MAVLink C library (mavlink_parse_char), пакування — mavlink_msg_*_pack.
 */
#ifndef MAV_LINK_H
#define MAV_LINK_H

#include <stdbool.h>
#include <stdint.h>

#include "ardupilotmega/mavlink.h"

#define MAV_LINK_DEFAULT_URL "tcp:127.0.0.1:5762"

/* Наші ідентифікатори за замовчуванням: наземна станція курсу.
 * 255 зазвичай зайнятий Mission Planner / QGroundControl, тому беремо 245. */
#define MAV_LINK_GCS_SYSID 245
#define MAV_LINK_GCS_COMPID MAV_COMP_ID_MISSIONPLANNER /* 190 */

typedef struct {
    int fd;                 /* дескриптор сокета або serial-порту; -1 — закрито */
    bool is_serial;
    char url[128];

    /* Хто ми в мережі MAVLink */
    uint8_t sysid;
    uint8_t compid;
    uint8_t mav_type;       /* MAV_TYPE_GCS або MAV_TYPE_ONBOARD_CONTROLLER */

    /* Кому надсилаємо команди: дізнаємось з першого HEARTBEAT автопілота */
    uint8_t target_sysid;
    uint8_t target_compid;

    /* Буфер прийому: read() може повернути пів пакета або три пакети одразу */
    uint8_t rx[512];
    int rx_len;
    int rx_pos;
    uint8_t chan;             /* канал бібліотеки: MAVLINK_COMM_0 (одна програма — один канал) */
    mavlink_status_t status;  /* копія стану розбору: лічильники помилок, прапорці v1/v2 */

    uint64_t last_hb_sent_ms;
    unsigned long msgs_received;
    unsigned long msgs_sent;
} MavLink;

/* Відкрити канал за адресою url. Повертає 0 або -1 (причину вже надруковано). */
int mav_open(MavLink *link, const char *url);
void mav_close(MavLink *link);

/* Змінити наші sysid/compid/тип (наприклад, для бортового комп'ютера). */
void mav_set_identity(MavLink *link, uint8_t sysid, uint8_t compid, uint8_t mav_type);

/* Надіслати готове повідомлення. 0 — успіх, -1 — помилка. */
int mav_send(MavLink *link, const mavlink_message_t *msg);

/* Отримати одне повідомлення, чекаючи не довше timeout_ms.
 * 1 — є повідомлення в *out, 0 — тайм-аут, -1 — з'єднання розірвано.
 * Попутно раз на секунду надсилає наш HEARTBEAT (mav_heartbeat_tick). */
int mav_recv(MavLink *link, mavlink_message_t *out, int timeout_ms);

/* Надіслати наш HEARTBEAT, якщо від попереднього минула секунда. */
void mav_heartbeat_tick(MavLink *link);

/* Час у мілісекундах від довільного моменту (монотонний, не стрибає). */
uint64_t mav_now_ms(void);
void mav_sleep_ms(int ms);

#endif /* MAV_LINK_H */
