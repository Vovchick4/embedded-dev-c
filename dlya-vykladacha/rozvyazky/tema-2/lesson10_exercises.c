/* Урок 10. Розв'язки вправ: біти, прапорці, пакування телеметрії, CRC8
 * Збірка: gcc -std=c11 -Wall -Wextra lesson10_exercises.c -o sol -lm && ./sol
 */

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

#define FLAG_ARMED    (1u << 0)
#define FLAG_GPS_OK   (1u << 1)
#define FLAG_BATT_LOW (1u << 2)
#define FLAG_FAILSAFE (1u << 3)

/* Вправа 1 (★). Робота з прапорцями.
 * set_flag — повертає status з УВІМКНЕНИМ бітом flag (решта без змін),
 * clear_flag — з ВИМКНЕНИМ бітом flag, has_flag — true, якщо біт flag увімкнений.
 * Результат приводь до uint8_t: (uint8_t)(...). */
uint8_t set_flag(uint8_t status, uint8_t flag)
{
    return (uint8_t)(status | flag);
}

uint8_t clear_flag(uint8_t status, uint8_t flag)
{
    return (uint8_t)(status & ~flag);
}

bool has_flag(uint8_t status, uint8_t flag)
{
    return (status & flag) != 0;
}

/* Вправа 2 (★). Байт як рядок з 8 символів '0'/'1', старший біт зліва, + '\0'.
 * out — місце на 9 символів. to_binary(5, s) -> s == "00000101". */
void to_binary(uint8_t value, char *out)
{
    for (int bit = 7; bit >= 0; bit--) {
        out[7 - bit] = ((value >> bit) & 1u) ? '1' : '0';
    }
    out[8] = '\0';
}

/* Вправа 3 (★★). 16-бітне число в байти little-endian і назад.
 * write_u16_le пише в buf[0] молодший байт (value & 0xFF), у buf[1] — старший (value >> 8).
 * read_u16_le збирає число з buf[0] (молодший) і buf[1] (старший). */
void write_u16_le(uint8_t *buf, uint16_t value)
{
    buf[0] = (uint8_t)(value & 0xFFu);
    buf[1] = (uint8_t)(value >> 8);
}

uint16_t read_u16_le(const uint8_t *buf)
{
    return (uint16_t)(buf[0] | (buf[1] << 8));
}

/* Вправа 4 (★). Контрольна сума XOR n байтів. Для n == 0 — 0. */
uint8_t xor_checksum(const uint8_t *data, size_t n)
{
    uint8_t sum = 0;
    for (size_t i = 0; i < n; i++) {
        sum ^= data[i];
    }
    return sum;
}

/* Вправа 5 (★★). CRC-8, поліном 0x07, початкове значення 0x00.
 * Для кожного байта: crc ^= байт; 8 разів: якщо старший біт crc (0x80) = 1 —
 * crc = (crc << 1) ^ 0x07, інакше crc = crc << 1. Обрізай до 8 біт: (uint8_t)(...).
 * Еталон: CRC8 рядка "123456789" = 0xF4. */
uint8_t crc8(const uint8_t *data, size_t n)
{
    uint8_t crc = 0x00;
    for (size_t i = 0; i < n; i++) {
        crc ^= data[i];
        for (int bit = 0; bit < 8; bit++) {
            if (crc & 0x80u) {
                crc = (uint8_t)((crc << 1) ^ 0x07u);
            } else {
                crc = (uint8_t)(crc << 1);
            }
        }
    }
    return crc;
}

/* Вправа 6 (★★★). ПІДСУМКОВА: пакет телеметрії.
 * Формат пакета — рівно TELEM_LEN = 6 байтів:
 *   [0] 0xA5             стартовий байт (маркер початку пакета)
 *   [1] alt_dm & 0xFF    висота в дециметрах, молодший байт   } little-endian
 *   [2] alt_dm >> 8      висота, старший байт                  }
 *   [3] battery          заряд, %
 *   [4] flags            прапорці статусу
 *   [5] CRC8 байтів [0]..[4]
 * pack_telemetry записує пакет в out (місце на out_size байтів) і повертає його довжину (6);
 *   якщо out_size < 6 — нічого не пише і повертає 0.
 * unpack_telemetry перевіряє довжину (рівно 6), стартовий байт, CRC і battery <= 100;
 *   якщо щось не так — повертає false і НЕ змінює *out. Інакше заповнює *out і повертає true.
 * Використай свої write_u16_le, read_u16_le і crc8. НЕ копіюй struct у пакет через memcpy —
 * у структурі є вирівнювання, а порядок байтів залежить від процесора. */
#define START_BYTE 0xA5
#define TELEM_LEN 6

typedef struct {
    uint16_t alt_dm; /* висота, дециметри (1234 = 123.4 м) */
    uint8_t battery; /* заряд, % */
    uint8_t flags;   /* FLAG_... */
} Telemetry;

size_t pack_telemetry(const Telemetry *t, uint8_t *out, size_t out_size)
{
    if (out_size < TELEM_LEN) {
        return 0;
    }
    out[0] = START_BYTE;
    write_u16_le(&out[1], t->alt_dm);
    out[3] = t->battery;
    out[4] = t->flags;
    out[5] = crc8(out, 5);
    return TELEM_LEN;
}

bool unpack_telemetry(const uint8_t *packet, size_t len, Telemetry *out)
{
    if (len != TELEM_LEN || packet[0] != START_BYTE) {
        return false;
    }
    if (crc8(packet, 5) != packet[5]) {
        return false;
    }
    if (packet[3] > 100) {
        return false;
    }
    out->alt_dm = read_u16_le(&packet[1]);
    out->battery = packet[3];
    out->flags = packet[4];
    return true;
}

int main(void)
{
    uint8_t s = 0;
    s = set_flag(s, FLAG_ARMED);
    s = set_flag(s, FLAG_BATT_LOW);
    check(s == 0x05, "1: ARMED + BATT_LOW = 0000 0101");
    check(set_flag(s, FLAG_ARMED) == s, "1: повторне встановлення нічого не ламає");
    check(clear_flag(s, FLAG_ARMED) == FLAG_BATT_LOW, "1: скинули ARMED, BATT_LOW лишився");
    check(clear_flag(s, FLAG_GPS_OK) == s, "1: скидання вимкненого біта нічого не змінює");
    check(has_flag(s, FLAG_BATT_LOW) && !has_flag(s, FLAG_GPS_OK), "1: has_flag");
    check(has_flag(0xFF, FLAG_FAILSAFE) && !has_flag(0, FLAG_FAILSAFE), "1: has_flag на 0xFF і 0");

    char bin[9] = "xxxxxxxx";
    to_binary(5, bin);
    check(strcmp(bin, "00000101") == 0, "2: 5 = 00000101");
    to_binary(0xB2, bin);
    check(strcmp(bin, "10110010") == 0, "2: 0xB2 = 10110010");
    char b0[9];
    char b255[9];
    to_binary(0, b0);
    to_binary(255, b255);
    check(strcmp(b0, "00000000") == 0 && strcmp(b255, "11111111") == 0, "2: 0 і 255");

    uint8_t buf[4] = {0};
    write_u16_le(buf, 0x04D2);
    check(buf[0] == 0xD2 && buf[1] == 0x04, "3: 0x04D2 -> D2 04");
    write_u16_le(buf + 2, 65535);
    check(buf[2] == 0xFF && buf[3] == 0xFF && read_u16_le(buf + 2) == 65535, "3: 65535 туди-назад");
    check(read_u16_le(buf) == 1234, "3: прочитали 1234");
    const uint8_t be[] = {0x00, 0x01};
    check(read_u16_le(be) == 256, "3: 00 01 -> 256 (старший байт другий)");

    const uint8_t x1[] = {0x01, 0x02, 0x03, 0xF0};
    const uint8_t x2[] = {0x5A, 0x5A};
    check(xor_checksum(x1, 4) == 0xF0, "4: XOR {01 02 03 F0} = F0");
    check(xor_checksum(NULL, 0) == 0, "4: порожній -> 0");
    check(xor_checksum(x2, 2) == 0, "4: x ^ x = 0");

    const char *ref = "123456789";
    const uint8_t c0[] = {0x00};
    const uint8_t c1[] = {0x01};
    const uint8_t cf[] = {0xFF};
    check(crc8((const uint8_t *)ref, strlen(ref)) == 0xF4, "5: CRC8(\"123456789\") = 0xF4");
    check(crc8(c0, 1) == 0x00, "5: CRC8({00}) = 00");
    check(crc8(c1, 1) == 0x07 && crc8(cf, 1) == 0xF3, "5: CRC8({01}) = 07, CRC8({FF}) = F3");

    Telemetry t = {1234, 87, (uint8_t)(FLAG_ARMED | FLAG_GPS_OK)};
    uint8_t pkt[8] = {0};
    size_t len = pack_telemetry(&t, pkt, sizeof(pkt));
    bool layout = len == 6 && pkt[0] == 0xA5 && pkt[1] == 0xD2 && pkt[2] == 0x04 && pkt[3] == 87 &&
                  pkt[4] == 0x03;
    check(layout, "6: пакет A5 D2 04 57 03 + CRC");
    check(len == 6 && pkt[5] == crc8(pkt, 5), "6: останній байт — CRC8 перших п'яти");
    uint8_t tiny[4] = {0};
    check(pack_telemetry(&t, tiny, sizeof(tiny)) == 0 && tiny[0] == 0, "6: замалий буфер -> 0, нічого не записано");

    Telemetry back = {0, 0, 0};
    bool ok = unpack_telemetry(pkt, len, &back);
    check(ok && back.alt_dm == 1234 && back.battery == 87 && back.flags == 0x03, "6: розпакували назад");

    uint8_t broken[TELEM_LEN];
    memcpy(broken, pkt, TELEM_LEN);
    broken[3] = 88; /* один байт пошкоджено в дорозі */
    Telemetry untouched = {7, 7, 7};
    check(!unpack_telemetry(broken, TELEM_LEN, &untouched) && untouched.alt_dm == 7 &&
              untouched.battery == 7,
          "6: пошкоджений пакет відкинуто, out не змінено");

    uint8_t wrong_start[TELEM_LEN];
    memcpy(wrong_start, pkt, TELEM_LEN);
    wrong_start[0] = 0x00;
    wrong_start[5] = crc8(wrong_start, 5); /* навіть з «правильною» CRC */
    check(!unpack_telemetry(wrong_start, TELEM_LEN, &back), "6: неправильний стартовий байт");
    check(!unpack_telemetry(pkt, 2, &back) && !unpack_telemetry(pkt, 7, &back),
          "6: неправильна довжина");

    uint8_t bad_batt[TELEM_LEN] = {0xA5, 0x00, 0x00, 150, 0x00, 0};
    bad_batt[5] = crc8(bad_batt, 5);
    check(!unpack_telemetry(bad_batt, TELEM_LEN, &back), "6: заряд 150% — неможливе значення");

    Telemetry max_t = {65535, 100, 0x0F};
    Telemetry max_back = {0, 0, 0};
    uint8_t max_pkt[TELEM_LEN];
    size_t max_len = pack_telemetry(&max_t, max_pkt, sizeof(max_pkt));
    check(unpack_telemetry(max_pkt, max_len, &max_back) && max_back.alt_dm == 65535 &&
              max_back.battery == 100 && max_back.flags == 0x0F,
          "6: граничні значення туди-назад");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
