// Урок 7. Вправи: порядок байтів, пакет телеметрії, облік втрат, UDP-сокет на localhost.
// Linux / WSL / macOS. Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// РОЗВ'ЯЗОК для викладача
#define _POSIX_C_SOURCE 200809L  // з -std=c11 вмикає POSIX-функції (сокети) у заголовках

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <unistd.h>

#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int g_failed = 0;
static void check(bool ok, const char *name)
{
    if (ok) {
        printf("[OK]   %s\n", name);
    } else {
        printf("[FAIL] %s\n", name);
        g_failed++;
    }
}

// Готова: CRC-8, поліном 0x07 (тема 3, урок 14). crc8("123456789") = 0xF4.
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

// Вправа 1 (★). Мережевий порядок (big-endian) вручну, без htons/htonl:
// put_u16be записує в out[0], out[1] 2 байти (старший першим), get_u32be збирає 4 байти з b[pos..].
void put_u16be(uint8_t *out, uint16_t v)
{
    out[0] = (uint8_t)(v >> 8);
    out[1] = (uint8_t)(v & 0xFF);
}

uint32_t get_u32be(const uint8_t *b, size_t pos)
{
    return ((uint32_t)b[pos] << 24) | ((uint32_t)b[pos + 1] << 16) | ((uint32_t)b[pos + 2] << 8) |
           (uint32_t)b[pos + 3];
}

// Вправа 2 (★★). Пакет телеметрії (тема 3, урок 14), 28 байтів:
// [0]=0xAA [1]=0x55 [2]=24, [3..26] дані LITTLE-endian, [27]=crc8 від байтів [2..26].
// Зсуви в даних: 0 seq u16, 2 time_ms u32, 6 roll i16, 8 pitch i16, 10 alt_cm i32,
// 14 lat_e7 i32, 18 lon_e7 i32, 22 sats u8, 23 flags u8.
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

static void put_u16le(uint8_t *p, uint16_t v)
{
    p[0] = (uint8_t)(v & 0xFF);
    p[1] = (uint8_t)(v >> 8);
}

static void put_u32le(uint8_t *p, uint32_t v)
{
    for (int i = 0; i < 4; i++) {
        p[i] = (uint8_t)((v >> (8 * i)) & 0xFF);
    }
}

static uint32_t get_u32le(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

void pack_telemetry(const Telemetry *t, uint8_t out[FRAME_LEN])
{
    out[0] = 0xAA;
    out[1] = 0x55;
    out[2] = 24;
    uint8_t *p = out + 3;
    put_u16le(p + 0, t->seq);
    put_u32le(p + 2, t->time_ms);
    put_u16le(p + 6, (uint16_t)t->roll_cdeg);
    put_u16le(p + 8, (uint16_t)t->pitch_cdeg);
    put_u32le(p + 10, (uint32_t)t->alt_cm);
    put_u32le(p + 14, (uint32_t)t->lat_e7);
    put_u32le(p + 18, (uint32_t)t->lon_e7);
    p[22] = t->sats;
    p[23] = t->flags;
    out[27] = crc8(out + 2, 25);
}

// Вправа 3 (★★). Розпакувати: рівно 28 байтів, синхробайти, LEN = 24, правильна CRC.
// Помилка -> false і *out не змінювати.
bool unpack_telemetry(const uint8_t *frame, size_t len, Telemetry *out)
{
    if (len != FRAME_LEN || frame[0] != 0xAA || frame[1] != 0x55 || frame[2] != 24 ||
        crc8(frame + 2, 25) != frame[27]) {
        return false;
    }
    const uint8_t *p = frame + 3;
    out->seq = (uint16_t)(p[0] | (p[1] << 8));
    out->time_ms = get_u32le(p + 2);
    out->roll_cdeg = (int16_t)(p[6] | (p[7] << 8));
    out->pitch_cdeg = (int16_t)(p[8] | (p[9] << 8));
    out->alt_cm = (int32_t)get_u32le(p + 10);
    out->lat_e7 = (int32_t)get_u32le(p + 14);
    out->lon_e7 = (int32_t)get_u32le(p + 18);
    out->sats = p[22];
    out->flags = p[23];
    return true;
}

// Вправа 4 (★★). Облік втрат за номером seq (uint16_t, після 65535 іде 0).
// Перший пакет — точка відліку. Далі: різниця d = (seq - очікуваний) за модулем 65536;
// d == 0 — норма; 0 < d < 32768 — пропущено d пакетів (lost += d), потім норма;
// d >= 32768 — старий/дубльований пакет (old_or_dup++), очікуваний НЕ змінюється.
typedef struct {
    int received;
    int lost;
    int old_or_dup;
    bool started;
    uint16_t expected;
} SeqTracker;

void seq_tracker_init(SeqTracker *s)
{
    memset(s, 0, sizeof(*s));
}

void seq_tracker_feed(SeqTracker *s, uint16_t seq)
{
    s->received++;
    if (!s->started) {
        s->started = true;
        s->expected = (uint16_t)(seq + 1);
        return;
    }
    uint16_t d = (uint16_t)(seq - s->expected);
    if (d >= 32768) {
        s->old_or_dup++;
        return;
    }
    s->lost += d;
    s->expected = (uint16_t)(seq + 1);
}

// Вправа 5 (★★). "127.0.0.1:14550" -> адреса і порт для struct sockaddr_in (обнули її спочатку).
// Використай inet_pton (повертає 1 при успіху) і htons. Порт 1..65535, тільки цифри. Помилка -> false.
bool parse_endpoint(const char *text, struct sockaddr_in *out)
{
    const char *colon = strrchr(text, ':');
    if (colon == NULL || colon == text || colon[1] == '\0') {
        return false;
    }
    char host[INET_ADDRSTRLEN];
    size_t host_len = (size_t)(colon - text);
    if (host_len >= sizeof(host)) {
        return false;
    }
    memcpy(host, text, host_len);
    host[host_len] = '\0';
    long port = 0;
    for (const char *p = colon + 1; *p != '\0'; p++) {
        if (*p < '0' || *p > '9' || port > 65535) {
            return false;
        }
        port = port * 10 + (*p - '0');
    }
    if (port < 1 || port > 65535) {
        return false;
    }
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    if (inet_pton(AF_INET, host, &addr.sin_addr) != 1) {
        return false;
    }
    *out = addr;
    return true;
}

// Вправа 6 (★★★). Справжній UDP на localhost в одній програмі:
// 1) сокет-приймач, bind на 127.0.0.1 порт 0 (ОС сама вибере вільний), getsockname — дізнатись порт;
// 2) сокет-відправник, sendto data на цей порт;
// 3) select з тайм-аутом 1 с, recvfrom у out (розмір out_size) — повернути кількість отриманих байтів
//    (нічого не прийшло або помилка — 0).
// Закрити обидва сокети в усіх випадках.
size_t udp_loopback(const uint8_t *data, size_t len, uint8_t *out, size_t out_size)
{
    size_t result = 0;
    int rx = socket(AF_INET, SOCK_DGRAM, 0);
    int tx = socket(AF_INET, SOCK_DGRAM, 0);
    if (rx >= 0 && tx >= 0) {
        struct sockaddr_in addr;
        memset(&addr, 0, sizeof(addr));
        addr.sin_family = AF_INET;
        addr.sin_port = htons(0);
        inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);
        socklen_t addr_len = sizeof(addr);
        if (bind(rx, (struct sockaddr *)&addr, sizeof(addr)) == 0 &&
            getsockname(rx, (struct sockaddr *)&addr, &addr_len) == 0 &&
            sendto(tx, data, len, 0, (struct sockaddr *)&addr, sizeof(addr)) == (ssize_t)len) {
            fd_set read_set;
            FD_ZERO(&read_set);
            FD_SET(rx, &read_set);
            struct timeval timeout = {1, 0};
            if (select(rx + 1, &read_set, NULL, NULL, &timeout) > 0) {
                ssize_t n = recvfrom(rx, out, out_size, 0, NULL, NULL);
                if (n > 0) {
                    result = (size_t)n;
                }
            }
        }
    }
    if (rx >= 0) {
        close(rx);
    }
    if (tx >= 0) {
        close(tx);
    }
    return result;
}

int main(void)
{
    uint8_t be[2] = {0, 0};
    put_u16be(be, 14550);
    check(be[0] == 0x38 && be[1] == 0xD6, "1: 14550 -> 38 D6 (як у заголовку UDP)");
    const uint8_t addr_bytes[] = {0xC0, 0xA8, 0x01, 0x0A};
    check(get_u32be(addr_bytes, 0) == 0xC0A8010Au, "1: C0 A8 01 0A -> 192.168.1.10");
    uint16_t net_port = htons(14550);
    uint8_t mem[2];
    memcpy(mem, &net_port, 2);  // як число з htons лежить у пам'яті
    check(mem[0] == be[0] && mem[1] == be[1], "1: збігається з htons на цьому ПК");

    Telemetry t = {258, 123456, -150, 230, 1234, 504501000, 305234000, 12, 0x07};
    uint8_t f[FRAME_LEN];
    pack_telemetry(&t, f);
    check(f[0] == 0xAA && f[1] == 0x55 && f[2] == 24, "2: AA 55 18 на початку");
    check(f[3] == 0x02 && f[4] == 0x01, "2: seq 258 little-endian: 02 01");
    check(f[9] == 0x6A && f[10] == 0xFF, "2: roll -150 -> 6A FF");
    check(f[0] == 0xAA && f[27] == crc8(f + 2, 25), "2: CRC8 у кінці");

    Telemetry back;
    memset(&back, 0, sizeof(back));
    check(unpack_telemetry(f, sizeof(f), &back) && back.seq == 258 && back.roll_cdeg == -150 && back.alt_cm == 1234 &&
              back.lat_e7 == 504501000 && back.sats == 12 && back.flags == 0x07,
          "3: туди й назад");
    Telemetry keep;
    memset(&keep, 0, sizeof(keep));
    keep.alt_cm = 777;
    uint8_t broken[FRAME_LEN];
    memcpy(broken, f, sizeof(broken));
    broken[12] ^= 0x10;
    check(!unpack_telemetry(broken, sizeof(broken), &keep) && keep.alt_cm == 777, "3: зіпсований біт -> false, out не змінено");
    check(!unpack_telemetry(f, sizeof(f) - 1, &keep), "3: 27 байтів -> false");
    uint8_t wrong_len[FRAME_LEN];
    memcpy(wrong_len, f, sizeof(wrong_len));
    wrong_len[2] = 25;
    wrong_len[27] = crc8(wrong_len + 2, 25);
    check(!unpack_telemetry(wrong_len, sizeof(wrong_len), &keep), "3: LEN != 24 -> false навіть з правильною CRC");

    SeqTracker s;
    seq_tracker_init(&s);
    const uint16_t seqs[] = {10, 11, 12, 15, 16};
    for (int i = 0; i < 5; i++) {
        seq_tracker_feed(&s, seqs[i]);
    }
    check(s.received == 5 && s.lost == 2 && s.old_or_dup == 0, "4: 10 11 12 15 16 — втрачено 2 (13, 14)");
    seq_tracker_feed(&s, 16);
    seq_tracker_feed(&s, 14);
    check(s.received == 7 && s.lost == 2 && s.old_or_dup == 2, "4: дубль 16 і запізнілий 14");
    SeqTracker w;
    seq_tracker_init(&w);
    const uint16_t wrap[] = {65534, 65535, 0, 2};
    for (int i = 0; i < 4; i++) {
        seq_tracker_feed(&w, wrap[i]);
    }
    check(w.received == 4 && w.lost == 1 && w.old_or_dup == 0, "4: перехід 65535 -> 0 — не втрата; пропущено тільки 1");

    struct sockaddr_in ep;
    memset(&ep, 0, sizeof(ep));
    check(parse_endpoint("127.0.0.1:14550", &ep) && ep.sin_family == AF_INET && ntohs(ep.sin_port) == 14550 &&
              ntohl(ep.sin_addr.s_addr) == 0x7F000001u,
          "5: 127.0.0.1:14550");
    check(!parse_endpoint("127.0.0.1", &ep) && !parse_endpoint("127.0.0.1:0", &ep) &&
              !parse_endpoint("127.0.0.1:70000", &ep),
          "5: без порту, порт 0, порт > 65535 — помилка");
    check(!parse_endpoint("300.1.1.1:5760", &ep) && !parse_endpoint(":5760", &ep) && !parse_endpoint("1.2.3.4:57x", &ep),
          "5: погана адреса або порт з літерами — помилка");

    uint8_t rx[64];
    size_t n = udp_loopback(f, sizeof(f), rx, sizeof(rx));
    check(n == FRAME_LEN && memcmp(rx, f, FRAME_LEN) == 0 && f[0] == 0xAA,
          "6: пакет пройшов через UDP на localhost без змін");
    const uint8_t one = 0x01;
    n = udp_loopback(&one, 1, rx, sizeof(rx));
    check(n == 1 && rx[0] == 0x01, "6: 1-байтова датаграма");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
