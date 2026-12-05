// Урок 2. Розбираємо справжній кадр по шарах: Ethernet -> IP -> TCP -> MAVLink.
// Кадр знято tcpdump-ом на інтерфейсі lo: "борт" (порт 5760, як SITL) шле наземній станції
// повідомлення GLOBAL_POSITION_INT. На lo MAC-адреси нульові — це нормально.
// Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static const uint8_t FRAME[] = {
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x08, 0x00, 0x45, 0x00,
    0x00, 0x5C, 0x04, 0xA5, 0x40, 0x00, 0x40, 0x06, 0x37, 0xF5, 0x7F, 0x00, 0x00, 0x01, 0x7F, 0x00,
    0x00, 0x01, 0x16, 0x80, 0xAA, 0xFE, 0x55, 0x13, 0x7C, 0xA0, 0x0A, 0xBA, 0xCA, 0x47, 0x80, 0x18,
    0x00, 0x40, 0xFE, 0x50, 0x00, 0x00, 0x01, 0x01, 0x08, 0x0A, 0xF0, 0xE3, 0x26, 0xE0, 0x3E, 0xF0,
    0x4F, 0xE2, 0xFD, 0x1C, 0x00, 0x00, 0x02, 0x01, 0x01, 0x21, 0x00, 0x00, 0xA6, 0x18, 0xBC, 0x37,
    0x08, 0x13, 0x12, 0x1E, 0x50, 0x80, 0x31, 0x12, 0x00, 0x71, 0x02, 0x00, 0x10, 0x27, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x28, 0x23, 0x19, 0x2F,
};
#define FRAME_SIZE sizeof(FRAME)

// У мережі числа йдуть big-endian: старший байт першим ("мережевий порядок байтів").
static unsigned be16(const uint8_t *b, size_t pos)
{
    return ((unsigned)b[pos] << 8) | b[pos + 1];
}

static void print_mac(const uint8_t *b, size_t pos)
{
    printf("%02x:%02x:%02x:%02x:%02x:%02x", b[pos], b[pos + 1], b[pos + 2], b[pos + 3], b[pos + 4], b[pos + 5]);
}

static void print_ip(const uint8_t *b, size_t pos)
{
    printf("%u.%u.%u.%u", b[pos], b[pos + 1], b[pos + 2], b[pos + 3]);
}

int main(void)
{
    printf("Кадр: %zu байтів\n\n", FRAME_SIZE);

    // Шар 2: Ethernet — 14 байтів
    printf("[Ethernet] 14 Б\n");
    printf("  куди (dst MAC):   ");
    print_mac(FRAME, 0);
    printf("\n  звідки (src MAC): ");
    print_mac(FRAME, 6);
    printf("\n  EtherType:        0x%04X (0x0800 = IPv4)\n", be16(FRAME, 12));

    // Шар 3: IPv4 — довжина заголовка в полі IHL (у 4-байтових словах)
    const size_t ip_start = 14;
    unsigned version = FRAME[ip_start] >> 4;
    unsigned ip_header_len = (FRAME[ip_start] & 0x0Fu) * 4;
    printf("[IPv4] %u Б\n", ip_header_len);
    printf("  версія %u, загальна довжина %u, TTL %u, протокол %u (6 = TCP, 17 = UDP)\n", version,
           be16(FRAME, ip_start + 2), FRAME[ip_start + 8], FRAME[ip_start + 9]);
    printf("  ");
    print_ip(FRAME, ip_start + 12);
    printf(" -> ");
    print_ip(FRAME, ip_start + 16);
    printf("\n");

    // Шар 4: TCP — довжина заголовка у старших 4 бітах байта 12
    const size_t tcp_start = ip_start + ip_header_len;
    unsigned tcp_header_len = (FRAME[tcp_start + 12] >> 4) * 4u;
    unsigned flags = FRAME[tcp_start + 13];
    printf("[TCP] %u Б (20 + 12 опцій)\n", tcp_header_len);
    printf("  порт %u -> порт %u, прапорці:%s%s%s%s\n", be16(FRAME, tcp_start), be16(FRAME, tcp_start + 2),
           (flags & 0x02) ? " SYN" : "", (flags & 0x10) ? " ACK" : "", (flags & 0x08) ? " PSH" : "",
           (flags & 0x01) ? " FIN" : "");

    // Шар 7: дані застосунку — MAVLink 2
    const size_t data_start = tcp_start + tcp_header_len;
    const size_t data_len = FRAME_SIZE - data_start;
    unsigned msgid = FRAME[data_start + 7] | (FRAME[data_start + 8] << 8) | (FRAME[data_start + 9] << 16);
    printf("[MAVLink] %zu Б\n", data_len);
    printf("  старт 0x%02X (MAVLink 2), довжина корисних даних %u, sysid %u, msgid %u (GLOBAL_POSITION_INT)\n",
           FRAME[data_start], FRAME[data_start + 1], FRAME[data_start + 5], msgid);

    size_t headers = FRAME_SIZE - data_len;
    printf("\nЗаголовки: %zu байтів, корисні дані: %zu байтів (%zu%% кадру)\n", headers, data_len,
           data_len * 100 / FRAME_SIZE);
    printf("Той самий пакет по UDP: %zu Б замість %zu Б\n", 14 + 20 + 8 + data_len, FRAME_SIZE);
    return 0;
}
