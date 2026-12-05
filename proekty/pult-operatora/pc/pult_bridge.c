/* «Міст» між пультом (Nucleo, USB) і дроном (ArduPilot SITL, MAVLink C library).
 *
 *   пульт --USB--> [ця програма] --MAVLink/TCP--> ArduPilot
 *   пульт <--USB-- [ця програма] <--MAVLink/TCP-- ArduPilot
 *
 * Що робить:
 *   BTN TAKEOFF  -> GUIDED + ARM + зліт на висоту з ручки пульта
 *   ALT 30       -> після зльоту дрон тримає висоту, яку показує ручка
 *   BTN LAND     -> посадка (режим LAND)
 *   BTN RTL      -> повернення додому (режим RTL)
 *   2 рази на секунду шле на пульт: TLM <висота> <заряд> <armed> <режим>
 *   Пульт мовчить > 5 с, а дрон у повітрі -> автоматичний RTL (failsafe)
 *
 * Уся програма — ОДИН потік і ОДИН цикл: poll() чекає до 20 мс, поки щось прийде
 * з пульта АБО від автопілота, далі обробляємо те, що прийшло, і перевіряємо таймери.
 * Ніде немає «надіслати команду і чекати відповідь»: відповідь (COMMAND_ACK) просто
 * прийде в одному з наступних обертів циклу, і тоді ми зробимо наступний крок.
 *
 * Запуск (симулятор уже працює):
 *   ./scripts/run.sh                       пульт на /dev/ttyACM0
 *   ./scripts/run.sh /dev/ttyACM1          інший порт
 *   ./scripts/run.sh /dev/pts/5            «уявний» пульт з fake_pult
 */
#define _POSIX_C_SOURCE 200809L

#include <poll.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "ardupilotmega/mavlink.h"
#include "drone_link.h"
#include "serial_port.h"

/* ---------- Налаштування ---------- */
#define TLM_PERIOD_S 0.5              /* як часто слати телеметрію на пульт */
#define PULT_TIMEOUT_S 5.0            /* пульт мовчить довше — failsafe */
#define GOTO_PERIOD_S 1.0             /* не частіше ніж раз на секунду міняти висоту */
#define STEP_TIMEOUT_S 3.0            /* скільки чекати відповіді автопілота на кожен крок */
#define MIN_TARGET_ALT_M 5            /* нижче не пускаємо, навіть якщо пульт попросить */
#define MAX_TARGET_ALT_M 50

/* Кроки зльоту. Кожен крок — команда автопілоту; наступний починається,
 * коли на попередню прийшло COMMAND_ACK «прийнято». Це і є неблокуючий конвеєр. */
typedef enum {
    STEP_IDLE,              /* нічого не робимо */
    STEP_WAIT_GUIDED,       /* попросили режим GUIDED, чекаємо відповідь */
    STEP_WAIT_ARM,          /* попросили ARM */
    STEP_WAIT_TAKEOFF       /* попросили TAKEOFF */
} TakeoffStep;

typedef struct {
    int target_alt_m;            /* що просить ручка пульта */
    TakeoffStep step;
    double step_deadline_s;
    float takeoff_alt_m;
    bool takeoff_in_progress;    /* зліт іде, ще не досягли висоти */
    double takeoff_started_s;
    bool altitude_control;       /* чи слухаємо ручку в польоті */
    double last_pult_s;          /* коли пульт востаннє щось надіслав */
    bool failsafe_done;
    int last_goto_alt_m;
    double last_goto_s;
    bool home_set;               /* GPS готовий і дім запам'ятали */
    double home_lat;
    double home_lon;
    const char *mode_request;    /* на який наш запит режиму чекаємо ACK: "LAND", "RTL"... або NULL */
} Bridge;

static SerialPort pult;
static DroneLink drone;
static Bridge st;

static void send_msg(const char *text)
{
    char line[64];
    snprintf(line, sizeof(line), "MSG %s", text);
    serial_write_line(&pult, line);
}

/* --------------------------------------------------------------------- команди з пульта */
static void handle_pult_line(const char *line)
{
    if (strncmp(line, "ALT ", 4) == 0) {
        int alt = atoi(line + 4);
        if (alt < MIN_TARGET_ALT_M) {
            alt = MIN_TARGET_ALT_M;
        }
        if (alt > MAX_TARGET_ALT_M) {
            alt = MAX_TARGET_ALT_M;
        }
        st.target_alt_m = alt;
        return;
    }
    if (strncmp(line, "HELLO", 5) == 0) {
        printf("Пульт на зв'язку: %s\n", line);
        send_msg("Bridge connected");
        return;
    }

    if (strcmp(line, "BTN TAKEOFF") == 0) {
        printf(">>> Кнопка ЗЛІТ\n");
        if (!st.home_set) {
            send_msg("Waiting GPS...");
            return;
        }
        if (drone.armed) {
            send_msg("Already armed");
            return;
        }
        if (st.step != STEP_IDLE || st.takeoff_in_progress) {
            send_msg("Wait...");
            return;
        }
        st.takeoff_alt_m = (float)st.target_alt_m;
        /* Крок 1 конвеєра: режим GUIDED. Далі — в handle_ack(), коли прийде відповідь. */
        link_send_set_mode(&drone, MODE_GUIDED);
        st.step = STEP_WAIT_GUIDED;
        st.step_deadline_s = now_s() + STEP_TIMEOUT_S;
        return;
    }

    if (strcmp(line, "BTN LAND") == 0) {
        printf(">>> Кнопка ПОСАДКА\n");
        st.altitude_control = false;   /* більше не слухаємо ручку, інакше вона «підніме» дрон назад */
        st.takeoff_in_progress = false;
        st.step = STEP_IDLE;
        link_send_set_mode(&drone, MODE_LAND);
        st.mode_request = "LAND";
        return;
    }

    if (strcmp(line, "BTN RTL") == 0) {
        printf(">>> Кнопка ДОДОМУ\n");
        st.altitude_control = false;
        st.takeoff_in_progress = false;
        st.step = STEP_IDLE;
        link_send_set_mode(&drone, MODE_RTL);
        st.mode_request = "RTL";
        return;
    }

    printf("(невідомий рядок від пульта: \"%s\")\n", line);
}

/* --------------------------------------------------------------------- відповіді автопілота */
static void handle_ack(uint16_t command, uint8_t result)
{
    bool ok = result == MAV_RESULT_ACCEPTED;

    if (command == MAV_CMD_DO_SET_MODE && st.step == STEP_WAIT_GUIDED) {
        if (!ok) {
            printf("GUIDED: %s\n", link_result_name(result));
            send_msg("Mode fail");
            st.step = STEP_IDLE;
            return;
        }
        link_send_command(&drone, MAV_CMD_COMPONENT_ARM_DISARM, 1, 0, 0);   /* крок 2: ARM */
        st.step = STEP_WAIT_ARM;
        st.step_deadline_s = now_s() + STEP_TIMEOUT_S;
        return;
    }
    if (command == MAV_CMD_COMPONENT_ARM_DISARM && st.step == STEP_WAIT_ARM) {
        if (!ok) {
            /* Найчастіше: автопілот ще «прогрівається» (EKF). Почекай і натисни ще раз. */
            printf("ARM fail: %s\n", link_result_name(result));
            send_msg("ARM fail");
            st.step = STEP_IDLE;
            return;
        }
        link_send_command(&drone, MAV_CMD_NAV_TAKEOFF, 0, 0, st.takeoff_alt_m);   /* крок 3: зліт */
        st.step = STEP_WAIT_TAKEOFF;
        st.step_deadline_s = now_s() + STEP_TIMEOUT_S;
        return;
    }
    if (command == MAV_CMD_NAV_TAKEOFF && st.step == STEP_WAIT_TAKEOFF) {
        printf("TAKEOFF: %s\n", link_result_name(result));
        st.step = STEP_IDLE;
        if (ok) {
            send_msg("Takeoff...");
            st.takeoff_in_progress = true;
            st.takeoff_started_s = now_s();
        } else {
            send_msg("Takeoff fail, retry");
        }
        return;
    }
    if (command == MAV_CMD_DO_SET_MODE && st.mode_request != NULL) {
        printf("%s: %s\n", st.mode_request, link_result_name(result));
        if (strcmp(st.mode_request, "LAND") == 0) {
            send_msg(ok ? "Landing" : "LAND fail");
        } else if (strcmp(st.mode_request, "RTL") == 0) {
            send_msg(ok ? "Going home" : "RTL fail");
        }
        st.mode_request = NULL;
    }
    /* Відповіді на SET_MESSAGE_INTERVAL та інші нам не важливі. */
}

/* --------------------------------------------------------------------- ручка -> висота */
static void follow_target_altitude(double now)
{
    /* Зліт закінчився? Тоді передаємо керування висотою ручці пульта. */
    if (st.takeoff_in_progress && drone.armed && drone.relative_alt_m >= st.takeoff_alt_m - 1.0f) {
        st.takeoff_in_progress = false;
        st.altitude_control = true;
        st.last_goto_alt_m = (int)st.takeoff_alt_m;
        printf("Злетіли. Висотою тепер керує ручка пульта.\n");
        send_msg("Knob = altitude");
    }

    /* Дрон сів / вимкнув мотори — нічим керувати. (Перші 3 с після команди зльоту не рахуються:
     * стан ARMED приходить у HEARTBEAT лише раз на секунду.) */
    if (!drone.armed && now - st.takeoff_started_s > 3.0) {
        st.altitude_control = false;
        st.takeoff_in_progress = false;
        return;
    }
    if (!st.altitude_control) {
        return;
    }
    if (st.target_alt_m == st.last_goto_alt_m || now - st.last_goto_s < GOTO_PERIOD_S) {
        return;
    }
    /* Висимо над точкою зльоту, змінюємо тільки висоту (над домом). */
    link_send_goto(&drone, st.home_lat, st.home_lon, (float)st.target_alt_m);
    printf("Нова висота: %d м\n", st.target_alt_m);
    st.last_goto_alt_m = st.target_alt_m;
    st.last_goto_s = now;
}

/* Рядок телеметрії для пульта: TLM 24.9 81 1 Guided */
static void send_tlm(void)
{
    char line[64];
    snprintf(line, sizeof(line), "TLM %.1f %d %d %s", drone.relative_alt_m, drone.battery_percent,
             drone.armed ? 1 : 0, link_mode_name(drone.custom_mode));
    serial_write_line(&pult, line);
}

int main(int argc, char **argv)
{
    const char *port_path = argc > 1 ? argv[1] : "/dev/ttyACM0";
    const char *host = argc > 2 ? argv[2] : "127.0.0.1";
    int tcp_port = argc > 3 ? atoi(argv[3]) : 5762;
    setvbuf(stdout, NULL, _IOLBF, 0);   /* друкувати рядок одразу, навіть якщо вивід у файл */

    /* ---- 1. Пульт ---- */
    if (!serial_open(&pult, port_path)) {
        printf("Не вдалося відкрити пульт: %s\n", port_path);
        printf("  - пульт підключений? (ls /dev/ttyACM*)\n");
        printf("  - WSL: зробив usbipd attach? (урок 3)\n");
        printf("  - немає прав: sudo usermod -aG dialout $USER і перезайди\n");
        printf("  - Serial Monitor у VS Code відкритий? Закрий його — порт може тримати тільки одна програма\n");
        return 1;
    }
    printf("Пульт: %s\n", port_path);

    /* ---- 2. Дрон ---- */
    printf("Шукаємо автопілот (%s:%d)...\n", host, tcp_port);
    if (!link_connect(&drone, host, tcp_port, 15.0)) {
        printf("Автопілот не знайдено. SITL запущений?\n");
        return 1;
    }
    link_request_rate(&drone, MAVLINK_MSG_ID_GLOBAL_POSITION_INT, 2.0f);
    link_request_rate(&drone, MAVLINK_MSG_ID_SYS_STATUS, 1.0f);
    printf("Чекаємо GPS...\n");
    send_msg("Waiting GPS...");

    /* ---- 3. Головний цикл ---- */
    memset(&st, 0, sizeof(st));
    st.target_alt_m = 10;
    st.takeoff_started_s = -100.0;
    st.last_pult_s = now_s();
    double last_tlm_s = 0;
    double last_heartbeat_s = 0;
    bool port_lost_reported = false;

    while (true) {
        /* (0) чекаємо до 20 мс, поки щось прийде з пульта АБО від автопілота */
        struct pollfd fds[2];
        fds[0].fd = pult.alive ? pult.fd : -1;   /* fd = -1: poll цей елемент пропускає */
        fds[0].events = POLLIN;
        fds[1].fd = drone.sock;
        fds[1].events = POLLIN;
        poll(fds, 2, 20);
        double now = now_s();

        /* (а) усе, що прийшло з пульта */
        char line[128];
        while (serial_read_line(&pult, line, sizeof(line))) {
            st.last_pult_s = now;
            if (st.failsafe_done) {
                printf("Пульт знову на зв'язку. (RTL не скасовуємо — керуй кнопками.)\n");
                st.failsafe_done = false;
            }
            handle_pult_line(line);
        }
        if (!pult.alive && !port_lost_reported) {
            printf("!!! Порт пульта зник (кабель?)\n");
            port_lost_reported = true;
        }

        /* (б) усе, що прийшло від автопілота */
        if (!link_receive(&drone)) {
            printf("!!! Зв'язок з автопілотом розірвано\n");
            return 1;
        }
        if (drone.ack_new) {
            drone.ack_new = false;
            handle_ack(drone.ack_command, drone.ack_result);
        }
        if (st.step != STEP_IDLE && now > st.step_deadline_s) {
            printf("Автопілот не відповів на команду\n");
            send_msg("No answer, retry");
            st.step = STEP_IDLE;
        }
        if (!st.home_set && drone.position_ok) {
            st.home_set = true;
            st.home_lat = drone.lat;
            st.home_lon = drone.lon;
            printf("GPS готовий. Дім запам'ятали. Можна натискати ЗЛІТ на пульті.\n");
            send_msg("Ready. Press TAKEOFF");
        }

        /* (в) ручка -> висота */
        follow_target_altitude(now);

        /* (г) failsafe: пульт мовчить, а дрон у повітрі -> додому */
        bool pult_silent = now - st.last_pult_s > PULT_TIMEOUT_S;
        if (pult_silent && drone.armed && !st.failsafe_done) {
            printf("!!! ЗВ'ЯЗОК З ПУЛЬТОМ ВТРАЧЕНО -> RTL\n");
            st.altitude_control = false;
            st.takeoff_in_progress = false;
            st.step = STEP_IDLE;
            link_send_set_mode(&drone, MODE_RTL);
            st.mode_request = "Failsafe RTL";
            st.failsafe_done = true;           /* RTL відправляємо ОДИН раз */
        }

        /* (д) таймери: наш HEARTBEAT автопілоту — раз на секунду, TLM на пульт — 2 рази на секунду */
        if (now - last_heartbeat_s >= 1.0) {
            link_send_heartbeat(&drone);
            last_heartbeat_s = now;
        }
        if (now - last_tlm_s >= TLM_PERIOD_S) {
            send_tlm();
            last_tlm_s = now;
        }
    }
}
