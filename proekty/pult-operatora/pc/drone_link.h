/* Зв'язок з автопілотом через MAVLink C library по TCP — БЕЗ очікування.
 *
 * Жодна функція тут не чекає відповіді: «надіслати» — одразу повертається,
 * «прочитати» — забирає лише те, що вже прийшло. Відповіді (COMMAND_ACK) головний
 * цикл моста помічає сам у полі ack_new. Тому міст ніколи не «зависає» і завжди
 * встигає слати телеметрію на пульт.
 */
#ifndef DRONE_LINK_H
#define DRONE_LINK_H

#include <stdbool.h>
#include <stdint.h>

/* Номери режимів ArduCopter (custom_mode у HEARTBEAT). */
enum {
    MODE_STABILIZE = 0,
    MODE_GUIDED = 4,
    MODE_RTL = 6,
    MODE_LAND = 9
};

typedef struct {
    int sock;                    /* TCP-сокет; -1 = немає зв'язку */
    uint8_t target_system;
    uint8_t target_component;
    bool heartbeat_seen;

    bool armed;
    uint32_t custom_mode;
    bool position_ok;            /* GPS готовий */
    double lat;
    double lon;
    float relative_alt_m;
    int battery_percent;         /* -1 = невідомо */

    bool ack_new;                /* прийшов новий COMMAND_ACK — головний цикл скидає в false */
    uint16_t ack_command;
    uint8_t ack_result;
} DroneLink;

/* Секунди від довільного моменту (монотонний годинник). Як HAL_GetTick() на платі, тільки в секундах. */
double now_s(void);

/* Підключитись по TCP і дочекатися HEARTBEAT автопілота (це єдине місце, де ми чекаємо —
 * при старті, поки пульту ще нічого не треба). true = є зв'язок. */
bool link_connect(DroneLink *link, const char *host, int port, double timeout_s);

/* Забрати з сокета все, що вже прийшло, і оновити поля. false = зв'язок розірвано. */
bool link_receive(DroneLink *link);

void link_send_heartbeat(DroneLink *link);
void link_send_command(DroneLink *link, uint16_t command, float p1, float p2, float p7);
void link_send_set_mode(DroneLink *link, uint32_t mode);
void link_send_goto(DroneLink *link, double lat, double lon, float relative_alt_m);
void link_request_rate(DroneLink *link, uint32_t msg_id, float rate_hz);

/* Коротка назва режиму для дисплея пульта (одне слово, латиницею). */
const char *link_mode_name(uint32_t mode);

/* MAV_RESULT_... -> текст для терміналу. */
const char *link_result_name(uint8_t result);

#endif /* DRONE_LINK_H */
