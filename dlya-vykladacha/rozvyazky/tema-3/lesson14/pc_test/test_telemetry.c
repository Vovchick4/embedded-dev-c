/*
 * Урок 14. Перевірка модуля telemetry.c на ПК, без плати.
 * Збірка (з папки firmware):
 *   gcc -std=c11 -Wall -Wextra -Iinclude pc_test/test_telemetry.c src/telemetry.c -o test_telemetry -lm
 *   ./test_telemetry
 */
#include "telemetry.h"

#include <math.h>
#include <stdbool.h>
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

int main(void)
{
    /* TODO 1: CRC8 */
    const char *digits = "123456789";
    check(tel_crc8((const uint8_t *)digits, 9) == 0xF4, "1: crc8(\"123456789\") = 0xF4");
    check(tel_crc8(NULL, 0) == 0x00, "1: порожні дані -> 0");
    const uint8_t one[] = {0x01};
    check(tel_crc8(one, 1) == 0x07, "1: crc8({0x01}) = 0x07 (сам поліном)");

    /* TODO 2: ковзне середнє */
    MovingAverage avg;
    ma_init(&avg, 4);
    check(fabsf(ma_add(&avg, 10.0f) - 10.0f) < 1e-5f, "2: одне значення -> воно саме");
    ma_add(&avg, 20.0f);
    check(fabsf(ma_add(&avg, 30.0f) - 20.0f) < 1e-5f, "2: (10+20+30)/3 = 20");
    ma_add(&avg, 40.0f);
    check(fabsf(ma_add(&avg, 50.0f) - 35.0f) < 1e-5f, "2: буфер повний: (20+30+40+50)/4 = 35");
    ma_reset(&avg);
    check(fabsf(ma_add(&avg, 7.0f) - 7.0f) < 1e-5f, "2: після ma_reset() усе з нуля");

    /* TODO 3: бінарний пакет */
    TelFrame f = {1, 123456, -150, 275, 15230, 504501000, 305234000, 9, 7};
    const uint8_t expected[TEL_FRAME_LEN] = {
        0xAA, 0x55, 0x18, 0x01, 0x00, 0x40, 0xE2, 0x01, 0x00, 0x6A,
        0xFF, 0x13, 0x01, 0x7E, 0x3B, 0x00, 0x00, 0x08, 0x13, 0x12,
        0x1E, 0x50, 0x80, 0x31, 0x12, 0x09, 0x07, 0x3E};
    uint8_t packet[TEL_FRAME_LEN + 4];
    memset(packet, 0xEE, sizeof packet);
    size_t n = tel_pack_frame(&f, packet);
    check(n == TEL_FRAME_LEN, "3: довжина пакета 28");
    check(memcmp(packet, expected, TEL_FRAME_LEN) == 0, "3: байти пакета збігаються з еталоном");
    check(packet[TEL_FRAME_LEN] == 0xEE, "3: за межі пакета нічого не записано");
    packet[10] ^= 0x01;   /* «перешкода» змінила один біт */
    check(tel_crc8(packet + 2, 1 + TEL_PAYLOAD_LEN) != packet[TEL_FRAME_LEN - 1],
          "3: зіпсований біт ловиться CRC");

    /* TODO 4: текстовий рядок */
    char line[96];
    const char *want = "TEL,1,123456,-150,275,15230,504501000,305234000,9,7*3A\n";
    size_t len = tel_format_csv(&f, line, sizeof line);
    check(len > 0 && strcmp(line, want) == 0, "4: рядок з CRC");
    check(len == strlen(want), "4: повернута довжина");
    TelFrame extreme = {65535, 4294967295UL, -32768, 32767, -2147483647 - 1, -900000000, -1800000000, 0, 0};
    check(tel_format_csv(&extreme, line, sizeof line) > 0 &&
              strcmp(line, "TEL,65535,4294967295,-32768,32767,-2147483648,-900000000,-1800000000,0,0*83\n") == 0,
          "4: крайні значення типів");
    char tiny[20];
    check(tel_format_csv(&f, tiny, sizeof tiny) == 0, "4: малий буфер -> 0");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
