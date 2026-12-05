// Урок 2. Вправи: заголовки Ethernet, IPv4, TCP/UDP — розбираємо кадр байт за байтом.
// Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// РОЗВ'ЯЗОК для викладача
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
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

// Вправа 1 (★). MAC-адреса з 6 байтів, починаючи з pos, у вигляді "aa:bb:cc:dd:ee:ff"
// (малі літери, завжди дві цифри) — записати в out (18 байтів). frame має len байтів.
// Якщо байтів не вистачає — out = "".
void mac_to_string(const uint8_t *frame, size_t len, size_t pos, char out[18])
{
    if (pos + 6 > len) {
        out[0] = '\0';
        return;
    }
    snprintf(out, 18, "%02x:%02x:%02x:%02x:%02x:%02x", frame[pos], frame[pos + 1], frame[pos + 2], frame[pos + 3],
             frame[pos + 4], frame[pos + 5]);
}

// Вправа 2 (★). Чи це широкомовна (broadcast) MAC-адреса ff:ff:ff:ff:ff:ff (6 байтів з pos)?
bool is_broadcast_mac(const uint8_t *frame, size_t len, size_t pos)
{
    if (pos + 6 > len) {
        return false;
    }
    for (size_t i = 0; i < 6; i++) {
        if (frame[pos + i] != 0xFF) {
            return false;
        }
    }
    return true;
}

// Вправа 3 (★). Назва EtherType: 0x0800 "IPv4", 0x0806 "ARP", 0x86DD "IPv6", 0x8100 "VLAN", інше "?".
const char *ether_type_name(unsigned type)
{
    switch (type) {
    case 0x0800:
        return "IPv4";
    case 0x0806:
        return "ARP";
    case 0x86DD:
        return "IPv6";
    case 0x8100:
        return "VLAN";
    default:
        return "?";
    }
}

// Вправа 4 (★★). Розбір заголовка IPv4, що починається з байта pos.
// version — старші 4 біти першого байта; header_len — молодші 4 біти * 4 (у байтах);
// ttl — байт 8; protocol — байт 9; src — "a.b.c.d" з байтів 12..15; dst — з 16..19.
// Не вистачає 20 байтів — повернути false (info не змінювати).
typedef struct {
    unsigned version;
    unsigned header_len;
    unsigned ttl;
    unsigned protocol;
    char src[16];
    char dst[16];
} Ipv4Info;

bool parse_ipv4(const uint8_t *frame, size_t len, size_t pos, Ipv4Info *info)
{
    if (pos + 20 > len) {
        return false;
    }
    const uint8_t *h = frame + pos;
    info->version = h[0] >> 4;
    info->header_len = (h[0] & 0x0Fu) * 4;
    info->ttl = h[8];
    info->protocol = h[9];
    snprintf(info->src, sizeof(info->src), "%u.%u.%u.%u", h[12], h[13], h[14], h[15]);
    snprintf(info->dst, sizeof(info->dst), "%u.%u.%u.%u", h[16], h[17], h[18], h[19]);
    return true;
}

// Вправа 5 (★★). Розмір Ethernet-кадру (без 4 байтів FCS) для payload байтів даних застосунку:
// Ethernet 14 + IPv4 20 + (TCP 20 або UDP 8) + payload.
// Але: дані Ethernet (усе після 14 байтів заголовка) не можуть бути коротші за 46 байтів —
// коротші доповнюються нулями (padding). Тобто кадр не менший за 60 байтів.
size_t frame_size(size_t payload, bool tcp)
{
    size_t size = 14 + 20 + (tcp ? 20 : 8) + payload;
    return size < 60 ? 60 : size;
}

// Вправа 6 (★★★). Знайти дані застосунку в кадрі: Ethernet (14) -> IPv4 (довжина з IHL) ->
// TCP (довжина = старші 4 біти байта 12 заголовка TCP, * 4) або UDP (8).
// Кінець даних визначай за полем "загальна довжина" IPv4 (байти 2-3, big-endian), а не за
// розміром кадру: у короткому кадрі в кінці може бути padding.
// Успіх: *offset — зміщення даних у кадрі, *payload_len — їхня довжина, повернути true.
// Повернути false, якщо EtherType не 0x0800, протокол не 6/17 або довжин не вистачає.
bool extract_payload(const uint8_t *frame, size_t len, size_t *offset, size_t *payload_len)
{
    if (len < 14 + 20 || frame[12] != 0x08 || frame[13] != 0x00) {
        return false;
    }
    const size_t ip = 14;
    const size_t ip_header = (frame[ip] & 0x0Fu) * 4;
    const size_t ip_total = ((size_t)frame[ip + 2] << 8) | frame[ip + 3];
    const unsigned protocol = frame[ip + 9];
    if (ip_header < 20 || ip_total < ip_header || ip + ip_total > len) {
        return false;
    }
    size_t l4_header;
    if (protocol == 6) {
        if (ip_total < ip_header + 20) {
            return false;
        }
        l4_header = (size_t)(frame[ip + ip_header + 12] >> 4) * 4;
    } else if (protocol == 17) {
        l4_header = 8;
    } else {
        return false;
    }
    if (ip_header + l4_header > ip_total) {
        return false;
    }
    *offset = ip + ip_header + l4_header;
    *payload_len = ip_total - ip_header - l4_header;
    return true;
}

int main(void)
{
    // Справжній кадр з уроку (lo, TCP 5760 -> 43774, MAVLink GLOBAL_POSITION_INT)
    const uint8_t tcp_frame[] = {
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x08, 0x00, 0x45, 0x00,
        0x00, 0x5C, 0x04, 0xA5, 0x40, 0x00, 0x40, 0x06, 0x37, 0xF5, 0x7F, 0x00, 0x00, 0x01, 0x7F, 0x00,
        0x00, 0x01, 0x16, 0x80, 0xAA, 0xFE, 0x55, 0x13, 0x7C, 0xA0, 0x0A, 0xBA, 0xCA, 0x47, 0x80, 0x18,
        0x00, 0x40, 0xFE, 0x50, 0x00, 0x00, 0x01, 0x01, 0x08, 0x0A, 0xF0, 0xE3, 0x26, 0xE0, 0x3E, 0xF0,
        0x4F, 0xE2, 0xFD, 0x1C, 0x00, 0x00, 0x02, 0x01, 0x01, 0x21, 0x00, 0x00, 0xA6, 0x18, 0xBC, 0x37,
        0x08, 0x13, 0x12, 0x1E, 0x50, 0x80, 0x31, 0x12, 0x00, 0x71, 0x02, 0x00, 0x10, 0x27, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x28, 0x23, 0x19, 0x2F,
    };
    // Короткий UDP-кадр: 192.168.1.10:14550 -> 192.168.1.255:14550, 4 байти даних, далі padding
    const uint8_t udp_frame[] = {
        0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02, 0x42, 0xac, 0x11, 0x00, 0x0A, 0x08, 0x00,  // Ethernet
        0x45, 0x00, 0x00, 0x20, 0x00, 0x01, 0x00, 0x00, 0x40, 0x11, 0x00, 0x00,              // IPv4 ...
        0xC0, 0xA8, 0x01, 0x0A, 0xC0, 0xA8, 0x01, 0xFF,                                      // ... адреси
        0x38, 0xD6, 0x38, 0xD6, 0x00, 0x0C, 0x00, 0x00,                                      // UDP
        0xDE, 0xAD, 0xBE, 0xEF,                                                              // дані
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,  // padding
    };
    const size_t tcp_len = sizeof(tcp_frame);
    const size_t udp_len = sizeof(udp_frame);

    char mac[18];
    mac_to_string(udp_frame, udp_len, 6, mac);
    check(strcmp(mac, "02:42:ac:11:00:0a") == 0, "1: MAC відправника 02:42:ac:11:00:0a");
    mac_to_string(tcp_frame, tcp_len, 0, mac);
    check(strcmp(mac, "00:00:00:00:00:00") == 0, "1: нульовий MAC на lo");
    strcpy(mac, "x");
    mac_to_string(udp_frame, udp_len, udp_len - 3, mac);
    check(strcmp(mac, "") == 0, "1: не вистачає байтів -> \"\"");

    check(is_broadcast_mac(udp_frame, udp_len, 0), "2: ff:ff:ff:ff:ff:ff — broadcast");
    check(!is_broadcast_mac(udp_frame, udp_len, 6), "2: MAC відправника — не broadcast");

    check(strcmp(ether_type_name(0x0800), "IPv4") == 0 && strcmp(ether_type_name(0x0806), "ARP") == 0,
          "3: IPv4 і ARP");
    check(strcmp(ether_type_name(0x8100), "VLAN") == 0 && strcmp(ether_type_name(0x86DD), "IPv6") == 0,
          "3: VLAN і IPv6");
    check(strcmp(ether_type_name(0x1234), "?") == 0, "3: невідомий -> ?");

    Ipv4Info t = {0};
    bool ok_t = parse_ipv4(tcp_frame, tcp_len, 14, &t);
    check(ok_t && t.version == 4 && t.header_len == 20, "4: версія 4, заголовок 20 байтів");
    check(ok_t && t.ttl == 64 && t.protocol == 6, "4: TTL 64, протокол 6 (TCP)");
    check(ok_t && strcmp(t.src, "127.0.0.1") == 0 && strcmp(t.dst, "127.0.0.1") == 0, "4: 127.0.0.1 -> 127.0.0.1");
    Ipv4Info u = {0};
    check(parse_ipv4(udp_frame, udp_len, 14, &u) && u.protocol == 17 && strcmp(u.src, "192.168.1.10") == 0 &&
              strcmp(u.dst, "192.168.1.255") == 0,
          "4: UDP 192.168.1.10 -> .255");
    check(!parse_ipv4(udp_frame, 30, 14, &u), "4: обрізаний заголовок -> false");

    check(frame_size(40, true) == 94, "5: 40 Б MAVLink по TCP -> 94");
    check(frame_size(40, false) == 82, "5: 40 Б по UDP -> 82");
    check(frame_size(4, false) == 60, "5: 4 Б по UDP -> 60 (padding до мінімуму)");
    check(frame_size(0, true) == 60, "5: порожній TCP-сегмент (ACK) -> 60");

    size_t off = 0;
    size_t plen = 0;
    check(extract_payload(tcp_frame, tcp_len, &off, &plen) && plen == 40 && tcp_frame[off] == 0xFD &&
              tcp_frame[off + 7] == 33,
          "6: з TCP-кадру — 40 Б MAVLink, msgid 33");
    check(extract_payload(udp_frame, udp_len, &off, &plen) && plen == 4 && udp_frame[off] == 0xDE &&
              udp_frame[off + 3] == 0xEF,
          "6: з UDP-кадру — рівно 4 Б, padding відкинуто");
    uint8_t arp[sizeof(udp_frame)];
    memcpy(arp, udp_frame, sizeof(arp));
    arp[13] = 0x06;
    check(!extract_payload(arp, sizeof(arp), &off, &plen), "6: ARP-кадр -> false");
    check(!extract_payload(tcp_frame, 30, &off, &plen), "6: обрізаний кадр -> false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
