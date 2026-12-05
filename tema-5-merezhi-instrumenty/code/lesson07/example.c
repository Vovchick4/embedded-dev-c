// Урок 7. Телеметрія по UDP: пакет з CRC8 з теми 3 (урок 14) між двома програмами на одному ПК.
// Linux / WSL / macOS (POSIX-сокети). На Windows — у WSL.
// Збірка: gcc -std=c11 -Wall -Wextra example.c -o example
// Запуск:  термінал 1: ./example recv 14560
//          термінал 2: ./example send 14560 5
#define _POSIX_C_SOURCE 200809L  // з -std=c11 вмикає POSIX-функції (сокети, nanosleep) у заголовках

#include <arpa/inet.h>   // htons, inet_pton, inet_ntop
#include <netinet/in.h>  // struct sockaddr_in
#include <sys/select.h>  // select
#include <sys/socket.h>  // socket, bind, sendto, recvfrom
#include <unistd.h>      // close

#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>  // nanosleep

// ---------- формат пакета (тема 3, урок 14): 0xAA 0x55 LEN=24, 24 байти даних LE, CRC8 ----------
#define FRAME_LEN 28

typedef struct {
    uint16_t seq;
    uint32_t time_ms;
    int16_t roll_cdeg;
    int16_t pitch_cdeg;
    int32_t alt_cm;
    int32_t lat_e7;
    int32_t lon_e7;
    uint8_t sats;
    uint8_t flags;
} Telemetry;

static uint8_t crc8(const uint8_t *data, size_t len)
{
    uint8_t crc = 0x00;
    for (size_t i = 0; i < len; i++) {
        crc ^= data[i];
        for (int bit = 0; bit < 8; bit++) {
            crc = (crc & 0x80) ? (uint8_t)((crc << 1) ^ 0x07) : (uint8_t)(crc << 1);
        }
    }
    return crc;
}

static void put_u16(uint8_t *p, uint16_t v)
{
    p[0] = (uint8_t)(v & 0xFF);
    p[1] = (uint8_t)(v >> 8);
}

static void put_u32(uint8_t *p, uint32_t v)
{
    for (int i = 0; i < 4; i++) {
        p[i] = (uint8_t)((v >> (8 * i)) & 0xFF);
    }
}

static uint32_t get_u32(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static void pack(const Telemetry *t, uint8_t *out)
{
    out[0] = 0xAA;
    out[1] = 0x55;
    out[2] = 24;
    uint8_t *p = out + 3;
    put_u16(p + 0, t->seq);
    put_u32(p + 2, t->time_ms);
    put_u16(p + 6, (uint16_t)t->roll_cdeg);
    put_u16(p + 8, (uint16_t)t->pitch_cdeg);
    put_u32(p + 10, (uint32_t)t->alt_cm);
    put_u32(p + 14, (uint32_t)t->lat_e7);
    put_u32(p + 18, (uint32_t)t->lon_e7);
    p[22] = t->sats;
    p[23] = t->flags;
    out[27] = crc8(out + 2, 25);
}

static void sleep_ms(long ms)
{
    struct timespec ts = {ms / 1000, (ms % 1000) * 1000000L};
    nanosleep(&ts, NULL);
}

// ---------- відправник ----------
static int run_sender(uint16_t port, int count)
{
    int sock = socket(AF_INET, SOCK_DGRAM, 0);  // UDP-сокет
    if (sock < 0) {
        perror("socket");
        return 1;
    }
    struct sockaddr_in to;
    memset(&to, 0, sizeof(to));
    to.sin_family = AF_INET;
    to.sin_port = htons(port);  // порт — у мережевому порядку байтів!
    inet_pton(AF_INET, "127.0.0.1", &to.sin_addr);

    for (int i = 0; i < count; i++) {
        Telemetry t = {(uint16_t)i, (uint32_t)(1000 + i * 200), -150, 230, 1000 + i * 50,
                       504501000, 305234000, 12, 0x07};
        uint8_t frame[FRAME_LEN];
        pack(&t, frame);
        if (i == 3) {
            frame[10] ^= 0x01;  // імітуємо перешкоду в каналі: один біт зіпсовано
        }
        ssize_t sent = sendto(sock, frame, sizeof(frame), 0, (struct sockaddr *)&to, sizeof(to));
        if (sent < 0) {
            perror("sendto");
            close(sock);
            return 1;
        }
        printf("надіслано seq=%d (%zd байтів)%s\n", i, sent, i == 3 ? " [зіпсовано]" : "");
        fflush(stdout);
        sleep_ms(200);  // 5 пакетів за секунду
    }
    close(sock);
    return 0;
}

// ---------- приймач ----------
static int run_receiver(uint16_t port)
{
    int sock = socket(AF_INET, SOCK_DGRAM, 0);
    if (sock < 0) {
        perror("socket");
        return 1;
    }
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);  // слухаємо тільки локально
    if (bind(sock, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        fprintf(stderr, "bind: %s (порт %u уже зайнятий?)\n", strerror(errno), (unsigned)port);
        close(sock);
        return 1;
    }
    printf("Слухаю UDP 127.0.0.1:%u (вихід після 3 с тиші)\n", (unsigned)port);
    fflush(stdout);

    int ok = 0;
    int bad = 0;
    int lost = 0;
    int expected = -1;
    for (;;) {
        fd_set read_set;
        FD_ZERO(&read_set);
        FD_SET(sock, &read_set);
        struct timeval timeout = {3, 0};
        int ready = select(sock + 1, &read_set, NULL, NULL, &timeout);  // чекаємо не довше 3 с
        if (ready == 0) {
            break;  // тиша
        }
        if (ready < 0) {
            perror("select");
            break;
        }
        uint8_t buf[256];
        struct sockaddr_in from;
        socklen_t from_len = sizeof(from);
        ssize_t n = recvfrom(sock, buf, sizeof(buf), 0, (struct sockaddr *)&from, &from_len);
        if (n < 0) {
            perror("recvfrom");
            break;
        }
        char ip[INET_ADDRSTRLEN];
        inet_ntop(AF_INET, &from.sin_addr, ip, sizeof(ip));
        if (n != FRAME_LEN || buf[0] != 0xAA || buf[1] != 0x55 || buf[2] != 24 || crc8(buf + 2, 25) != buf[27]) {
            printf("від %s:%u %zd Б — ПОМИЛКА CRC/формату, відкинуто\n", ip, (unsigned)ntohs(from.sin_port), n);
            fflush(stdout);
            bad++;
            continue;
        }
        const uint8_t *p = buf + 3;
        int seq = p[0] | (p[1] << 8);
        int32_t alt_cm = (int32_t)get_u32(p + 10);
        int32_t lat_e7 = (int32_t)get_u32(p + 14);
        if (expected >= 0 && seq > expected) {
            lost += seq - expected;
        }
        expected = seq + 1;
        ok++;
        printf("від %s:%u seq=%d alt=%.2f м lat=%.7f sats=%u\n", ip, (unsigned)ntohs(from.sin_port), seq,
               alt_cm / 100.0, lat_e7 / 1e7, (unsigned)p[22]);
        fflush(stdout);
    }
    printf("Прийнято %d, з помилкою %d, втрачено (за seq) %d\n", ok, bad, lost);
    close(sock);
    return 0;
}

int main(int argc, char *argv[])
{
    if (argc >= 3 && strcmp(argv[1], "recv") == 0) {
        return run_receiver((uint16_t)strtol(argv[2], NULL, 10));
    }
    if (argc >= 4 && strcmp(argv[1], "send") == 0) {
        return run_sender((uint16_t)strtol(argv[2], NULL, 10), (int)strtol(argv[3], NULL, 10));
    }
    printf("Використання:\n  %s recv <порт>\n  %s send <порт> <кількість>\n", argv[0], argv[0]);
    return 1;
}
