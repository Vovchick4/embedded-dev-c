/* Контрольна сума CRC-8 (поліном 0x07) проти XOR (тема 2, урок 10) */
#include <stdint.h>
#include <stdio.h>
#include <string.h>

uint8_t xor_checksum(const uint8_t *data, size_t n)
{
    uint8_t x = 0;
    for (size_t i = 0; i < n; i++) {
        x ^= data[i];
    }
    return x;
}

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

int main(void)
{
    const char *test = "123456789";
    printf("CRC8(\"123456789\") = 0x%02X (еталон 0xF4)\n", crc8((const uint8_t *)test, strlen(test)));

    uint8_t data[] = {0x01, 0x02, 0x03};
    printf("дані 01 02 03: XOR = 0x%02X, CRC8 = 0x%02X\n", xor_checksum(data, sizeof(data)), crc8(data, sizeof(data)));
    uint8_t swapped[] = {0x02, 0x01, 0x03};  /* байти переставили місцями */
    printf("дані 02 01 03: XOR = 0x%02X, CRC8 = 0x%02X\n", xor_checksum(swapped, sizeof(swapped)), crc8(swapped, sizeof(swapped)));
    printf("XOR не помітив перестановки, а CRC8 — помітив.\n");
    return 0;
}
