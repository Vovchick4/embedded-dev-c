/* Готові функції польоту (урок 4) на MAVLink C library. Ти вже писав такі в темі 4, уроки 3–5.
 * Нове тут — «вартовий» FlightGuard, який у польоті перевіряє, чи дрон не в зоні.
 *
 * Заголовок НЕ підключає mavlink.h: решті програми не треба знати, як саме
 * пакуються байти. MAVLink живе лише всередині flight.c.
 */
#ifndef FLIGHT_H
#define FLIGHT_H

#include <stdbool.h>
#include <stdint.h>

#include "grid.h"
#include "route.h"

/* Номери режимів ArduCopter (custom_mode у HEARTBEAT). У mavlink.h є ті самі під іменами
 * COPTER_MODE_..., але цей заголовок не підключає mavlink.h, тому свої. */
enum {
    MODE_STABILIZE = 0,
    MODE_GUIDED = 4,
    MODE_RTL = 6,
    MODE_LAND = 9
};

/* Усе, що програма знає про дрон. Оновлюється в drone_wait() з вхідних повідомлень. */
typedef struct {
    int sock;                    /* TCP-сокет до автопілота; -1 = немає зв'язку */
    uint8_t target_system;       /* sysid автопілота (з його HEARTBEAT) */
    uint8_t target_component;

    bool heartbeat_seen;
    bool armed;                  /* мотори увімкнені */
    uint32_t custom_mode;        /* режим польоту: MODE_... */

    bool position_ok;            /* GPS готовий: прийшла позиція не (0, 0) */
    GeoPoint position;
    float relative_alt_m;        /* висота над домом */
    int battery_percent;         /* -1 = ще не знаємо */

    uint16_t ack_command;        /* остання відповідь COMMAND_ACK: на яку команду */
    int ack_result;              /* MAV_RESULT_...; -1 = відповіді ще не було */

    double last_heartbeat_sent_s;
} Drone;

/* Секунди від довільного моменту (монотонний годинник, не стрибає при зміні часу). */
double now_s(void);

/* Підключитись до автопілота по TCP і дочекатися його HEARTBEAT. true = є зв'язок. */
bool drone_connect(Drone *drone, const char *host, int port, double timeout_s);
void drone_close(Drone *drone);

/* «Почекати» seconds секунд, увесь цей час приймаючи повідомлення від дрона
 * і раз на секунду надсилаючи наш HEARTBEAT. Замість sleep() — завжди це. */
void drone_wait(Drone *drone, double seconds);

/* Попросити автопілот надсилати повідомлення msg_id з частотою rate_hz. */
bool drone_request_rate(Drone *drone, uint32_t msg_id, float rate_hz);

/* Дочекатися GPS (позиції, відмінної від нуля). true = готовий. */
bool drone_wait_gps(Drone *drone, double timeout_s);

/* GUIDED + ARM + зліт з повторними спробами (поки SITL «прогрівається»). true = злетіли. */
bool arm_and_takeoff(Drone *drone, float altitude_m);

/* Вартовий: раз на секунду дивиться, в якій клітинці дрон.
 * Рахує, скільки разів дрон був у зоні '#', у буфері '+' або взагалі за межами карти. */
typedef struct {
    const Grid *original;     /* карта БЕЗ буфера (справжні зони) */
    const Grid *buffered;     /* карта З буфером */
    GeoPoint home;
    int zone_seconds;
    int buffer_seconds;
    int outside_seconds;
} FlightGuard;

void guard_check(FlightGuard *guard, GeoPoint now);
void guard_print_report(const FlightGuard *guard);

/* Летіти в точку (висота altitude_m над домом) і чекати, поки долетимо (ближче ARRIVED_RADIUS_M).
 * Повертає false, якщо мотори вимкнулись у дорозі або зник зв'язок. */
bool fly_to(Drone *drone, GeoPoint target, float altitude_m, FlightGuard *guard);

/* Пролетіти по точках маршруту (перша точка — там, де дрон уже є, її пропускаємо). */
bool fly_route(Drone *drone, const Grid *grid, GeoPoint home, float altitude_m, const Cell *points, int n,
               FlightGuard *guard);

/* Посадка тут і очікування, поки мотори вимкнуться. */
void land_and_wait(Drone *drone);

#endif /* FLIGHT_H */
