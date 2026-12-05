/* Урок 3. Перше підключення до автопілота по MAVLink — «вручну», без нашого mav_link.c.
 *
 * Що робить:
 *   1) TCP-клієнт: socket() + connect() до 127.0.0.1:5762 (порт SERIAL1 у SITL);
 *   2) раз на секунду надсилає СВІЙ HEARTBEAT (ми — наземна станція, sysid 245);
 *   3) poll() чекає байти не довше 200 мс, mavlink_parse_char() збирає з них пакети;
 *   4) знаходить HEARTBEAT автопілота і друкує, хто це;
 *   5) 5 секунд рахує, які повідомлення приходять.
 *
 *   ./lesson03_connect                    — 127.0.0.1:5762
 *   ./lesson03_connect --hex              — ще й показати байти перших пакетів
 *   ./lesson03_connect 192.168.1.20 5762  — інша адреса
 *
 * Те саме, але акуратно запаковане для всіх наступних уроків, — у common/mav_link.c.
 */
#define _DEFAULT_SOURCE        /* POSIX-функції в режимі -std=c11 (Linux) */
#define _DARWIN_C_SOURCE       /* те саме для macOS */

#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <poll.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>

#include "ardupilotmega/mavlink.h"   /* MAVLink C library: діалект ArduPilot (включає common) */

#define OUR_SYSID 245                /* наземна станція курсу */
#define OUR_COMPID MAV_COMP_ID_MISSIONPLANNER

static uint64_t now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000u + (uint64_t)(ts.tv_nsec / 1000000);
}

/* Назви повідомлень, які ми зустрінемо в курсі (повний список — у документації MAVLink). */
static const char *msg_name(uint32_t msgid)
{
    switch (msgid) {
    case MAVLINK_MSG_ID_HEARTBEAT: return "HEARTBEAT";
    case MAVLINK_MSG_ID_SYS_STATUS: return "SYS_STATUS";
    case MAVLINK_MSG_ID_GPS_RAW_INT: return "GPS_RAW_INT";
    case MAVLINK_MSG_ID_ATTITUDE: return "ATTITUDE";
    case MAVLINK_MSG_ID_GLOBAL_POSITION_INT: return "GLOBAL_POSITION_INT";
    case MAVLINK_MSG_ID_PARAM_VALUE: return "PARAM_VALUE";
    case MAVLINK_MSG_ID_COMMAND_ACK: return "COMMAND_ACK";
    case MAVLINK_MSG_ID_VFR_HUD: return "VFR_HUD";
    case MAVLINK_MSG_ID_STATUSTEXT: return "STATUSTEXT";
    case MAVLINK_MSG_ID_TIMESYNC: return "TIMESYNC";
    case MAVLINK_MSG_ID_SYSTEM_TIME: return "SYSTEM_TIME";
    case MAVLINK_MSG_ID_HOME_POSITION: return "HOME_POSITION";
    default: return "(інше)";
    }
}

static void print_hex(const char *title, const uint8_t *buf, int len)
{
    printf("%s (%d Б):", title, len);
    for (int i = 0; i < len; i++) {
        printf(" %02X", buf[i]);
    }
    printf("\n");
}

static int send_heartbeat(int fd, bool show_hex)
{
    mavlink_message_t msg;
    uint8_t buf[MAVLINK_MAX_PACKET_LEN];
    /* Хто ми: GCS, без автопілота, без режимів, стан «активний» */
    mavlink_msg_heartbeat_pack(OUR_SYSID, OUR_COMPID, &msg, MAV_TYPE_GCS,
                               MAV_AUTOPILOT_INVALID, 0, 0, MAV_STATE_ACTIVE);
    uint16_t len = mavlink_msg_to_send_buffer(buf, &msg);   /* структура -> байти з CRC */
    if (show_hex) {
        print_hex("Наш HEARTBEAT", buf, len);
    }
    return send(fd, buf, len, 0) == (ssize_t)len ? 0 : -1;
}

/* Показати заголовок отриманого пакета по полях. */
static void print_frame(const mavlink_message_t *msg)
{
    uint8_t buf[MAVLINK_MAX_PACKET_LEN];
    uint16_t len = mavlink_msg_to_send_buffer(buf, msg);
    char title[96];
    snprintf(title, sizeof(title), "Отримано %s", msg_name(msg->msgid));
    print_hex(title, buf, len);
    printf("    старт 0x%02X (%s), len %u, seq %u, sysid %u, compid %u, msgid %u, CRC 0x%04X\n",
           msg->magic, msg->magic == MAVLINK_STX ? "MAVLink 2" : "MAVLink 1",
           msg->len, msg->seq, (unsigned)msg->sysid, msg->compid, (unsigned)msg->msgid,
           msg->checksum);
}

int main(int argc, char **argv)
{
    bool show_hex = false;
    const char *host = "127.0.0.1";
    int port = 5762;
    int positional = 0;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--hex") == 0) {
            show_hex = true;
        } else if (positional == 0) {
            host = argv[i];
            positional++;
        } else {
            port = atoi(argv[i]);
        }
    }

    /* 1. TCP-клієнт */
    printf("Підключаюся до tcp:%s:%d ...\n", host, port);
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) {
        perror("socket");
        return 1;
    }
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    if (inet_pton(AF_INET, host, &addr.sin_addr) != 1) {
        printf("Неправильна IP-адреса: %s\n", host);
        close(fd);
        return 1;
    }
    if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        printf("Не вдалося підключитися: %s\n", strerror(errno));
        printf("Автопілот не знайдено. Чи запущено SITL і чи правильний порт (5762)?\n");
        close(fd);
        return 1;
    }

    /* 2-4. Цикл: надсилаємо HEARTBEAT, читаємо байти, збираємо пакети */
    mavlink_message_t msg;
    mavlink_status_t status;
    uint8_t rx[512];
    unsigned counts[256] = {0};      /* скільки разів прийшло повідомлення з msgid < 256 */
    bool found = false;
    int frames_shown = 0;
    uint64_t start = now_ms();
    uint64_t found_at = 0;
    uint64_t last_hb = 0;

    for (;;) {
        uint64_t now = now_ms();
        if (!found && now - start > 10000) {
            printf("Автопілот не знайдено за 10 с. Чи запущено SITL і чи правильний порт?\n");
            close(fd);
            return 1;
        }
        if (found && now - found_at > 5000) {
            break;
        }
        if (now - last_hb >= 1000) {
            last_hb = now;
            if (send_heartbeat(fd, show_hex && last_hb - start < 500) != 0) {
                printf("Не вдалося надіслати HEARTBEAT: %s\n", strerror(errno));
                close(fd);
                return 1;
            }
        }

        struct pollfd p = {fd, POLLIN, 0};
        int rc = poll(&p, 1, 200);       /* чекаємо дані не довше 200 мс */
        if (rc <= 0) {
            continue;                    /* тайм-аут — ще раз по колу (і HEARTBEAT вчасно) */
        }
        ssize_t n = recv(fd, rx, sizeof(rx), 0);
        if (n <= 0) {
            printf("З'єднання закрито.\n");
            close(fd);
            return 1;
        }
        for (ssize_t i = 0; i < n; i++) {
            /* Байт за байтом: функція поверне 1, коли пакет зібрано і CRC збіглася */
            if (!mavlink_parse_char(MAVLINK_COMM_0, rx[i], &msg, &status)) {
                continue;
            }
            if (show_hex && frames_shown < 3) {
                print_frame(&msg);
                frames_shown++;
            }
            if (msg.msgid < 256) {
                counts[msg.msgid]++;
            }
            if (!found && msg.msgid == MAVLINK_MSG_ID_HEARTBEAT) {
                mavlink_heartbeat_t hb;
                mavlink_msg_heartbeat_decode(&msg, &hb);
                if (hb.type == MAV_TYPE_GCS) {
                    continue;            /* це інша наземна станція, не автопілот */
                }
                found = true;
                found_at = now_ms();
                bool armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;
                printf("Автопілот знайдено!\n");
                printf("  sysid %u, compid %u\n", (unsigned)msg.sysid, msg.compid);
                printf("  тип апарата %u (%s), автопілот %u (%s)\n", hb.type,
                       hb.type == MAV_TYPE_QUADROTOR ? "квадрокоптер" : "інший",
                       hb.autopilot,
                       hb.autopilot == MAV_AUTOPILOT_ARDUPILOTMEGA ? "ArduPilot" : "інший");
                printf("  custom_mode %u (0 = STABILIZE), %s\n", (unsigned)hb.custom_mode,
                       armed ? "ARMED" : "DISARMED");
                printf("  протокол: MAVLink %d\n", msg.magic == MAVLINK_STX ? 2 : 1);
                printf("Слухаю 5 с ...\n");
            }
        }
    }

    /* 5. Статистика */
    printf("\nmsgid  назва                     кількість за 5 с\n");
    for (int id = 0; id < 256; id++) {
        if (counts[id] == 0) {
            continue;
        }
        printf("%5d  %-24s  %u\n", id, msg_name((uint32_t)id), counts[id]);
    }
    printf("Помилок розбору (зіпсованих пакетів): %u\n", status.packet_rx_drop_count);
    printf("Готово.\n");
    close(fd);
    return 0;
}
