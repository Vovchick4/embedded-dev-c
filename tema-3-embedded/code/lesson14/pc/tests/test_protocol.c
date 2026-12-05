/*
 * Модульні тести protocol.c (запуск: ctest --test-dir build або ./build/test_protocol).
 * Еталонні пакети — ті самі, що в firmware/pc_test/test_telemetry.c: так перевіряємо,
 * що прошивка і приймач розуміють один формат.
 */
#include "protocol.h"

#include <math.h>
#include <stdbool.h>
#include <stdio.h>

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
    Telemetry t;
    check(rx_crc8((const uint8_t *)"123456789", 9) == 0xF4, "crc8(\"123456789\") = 0xF4");

    check(rx_parse_text_line("TEL,1,123456,-150,275,15230,504501000,305234000,9,7*3A", &t) == 1,
          "текст: правильний рядок");
    check(t.seq == 1 && t.time_ms == 123456UL && fabs(t.roll_deg + 1.5) < 1e-9 &&
              fabs(t.alt_m - 152.3) < 1e-9 && fabs(t.lat - 50.4501) < 1e-9 && t.sats == 9 && t.flags == 7,
          "текст: значення полів");
    check(rx_parse_text_line("TEL,1,123456,-150,275,15230,504501000,305234000,9,7*3B", &t) == -1,
          "текст: погана CRC");
    check(rx_parse_text_line("TEL,1,2,3*00", &t) == -1, "текст: мало полів");
    check(rx_parse_text_line("Hello from Nucleo", &t) == 0, "текст: не телеметрія");

    const uint8_t frame[28] = {
        0xAA, 0x55, 0x18, 0x01, 0x00, 0x40, 0xE2, 0x01, 0x00, 0x6A,
        0xFF, 0x13, 0x01, 0x7E, 0x3B, 0x00, 0x00, 0x08, 0x13, 0x12,
        0x1E, 0x50, 0x80, 0x31, 0x12, 0x09, 0x07, 0x3E};
    BinaryParser bp;
    rx_binary_init(&bp);
    int r = 0;
    const uint8_t junk[3] = {0x12, 0xAA, 0x00};   /* сміття перед пакетом не заважає */
    for (int i = 0; i < 3; i++) {
        rx_binary_feed(&bp, junk[i], &t);
    }
    for (int i = 0; i < 28; i++) {
        r = rx_binary_feed(&bp, frame[i], &t);
    }
    check(r == 1 && t.seq == 1 && fabs(t.pitch_deg - 2.75) < 1e-9 && fabs(t.lon - 30.5234) < 1e-9,
          "бінарний: пакет розібрано");
    uint8_t bad[28];
    for (int i = 0; i < 28; i++) {
        bad[i] = frame[i];
    }
    bad[12] ^= 0x40;
    for (int i = 0; i < 28; i++) {
        r = rx_binary_feed(&bp, bad[i], &t);
    }
    check(r == -1, "бінарний: зіпсований пакет відкинуто");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
