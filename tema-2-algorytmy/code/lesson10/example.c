/* Урок 10. Робота з бітами та типи фіксованого розміру
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <inttypes.h> /* PRIu16 і подібні макроси для printf; підключає stdint.h */
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

/* Прапорці статусу дрона: кожен займає свій біт */
#define FLAG_ARMED    (1u << 0) /* 0000 0001 — мотори активовані (arm) */
#define FLAG_GPS_OK   (1u << 1) /* 0000 0010 — є GPS-фікс */
#define FLAG_BATT_LOW (1u << 2) /* 0000 0100 — низький заряд */
#define FLAG_FAILSAFE (1u << 3) /* 0000 1000 — аварійний режим */

/* Байт у вигляді "0000 0000" (out — місце на 10 символів) */
void to_binary(uint8_t value, char *out)
{
    int k = 0;
    for (int bit = 7; bit >= 0; bit--) {
        out[k++] = ((value >> bit) & 1u) ? '1' : '0';
        if (bit == 4) {
            out[k++] = ' ';
        }
    }
    out[k] = '\0';
}

/* Друк байта двійково — щоб не заводити буфер у кожному місці */
void print_bin(const char *label, uint8_t value)
{
    char s[10];
    to_binary(value, s);
    printf("%s%s\n", label, s);
}

void print_status(const char *label, uint8_t status)
{
    char bin[10];
    char names[64] = "[";
    if (status & FLAG_ARMED) {
        strcat(names, " ARMED");
    }
    if (status & FLAG_GPS_OK) {
        strcat(names, " GPS_OK");
    }
    if (status & FLAG_BATT_LOW) {
        strcat(names, " BATT_LOW");
    }
    if (status & FLAG_FAILSAFE) {
        strcat(names, " FAILSAFE");
    }
    strcat(names, " ]");
    to_binary(status, bin);
    printf("%s  %-28s%s\n", bin, names, label);
}

/* Записати 16-бітне число двома байтами, little-endian (молодший байт першим) */
void write_u16_le(uint8_t *buf, uint16_t value)
{
    buf[0] = (uint8_t)(value & 0xFFu);
    buf[1] = (uint8_t)(value >> 8);
}

uint16_t read_u16_le(const uint8_t *buf)
{
    return (uint16_t)(buf[0] | (buf[1] << 8));
}

uint8_t xor_checksum(const uint8_t *data, size_t n)
{
    uint8_t sum = 0;
    for (size_t i = 0; i < n; i++) {
        sum ^= data[i];
    }
    return sum;
}

/* CRC-8, поліном 0x07 (x^8 + x^2 + x + 1), початкове значення 0 */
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

/* Бітові поля: компілятор сам пакує поля в біти. Зручно, але НЕпереносно! */
typedef struct {
    unsigned armed : 1;
    unsigned gps_ok : 1;
    unsigned batt_low : 1;
    unsigned failsafe : 1;
    unsigned mode : 4; /* 0..15 */
} StatusBits;

/* Структура з «дірками»: компілятор вирівнює uint16_t на парну адресу */
typedef struct {
    uint8_t start;
    uint16_t alt_dm;
    uint8_t battery;
} PaddedPacket;

int main(void)
{
    printf("=== Системи числення ===\n");
    uint8_t v = 0xB2;
    char bin[10];
    to_binary(v, bin);
    printf("двійкова %s = десяткова %u = шістнадцяткова 0x%02X\n", bin, v, v);
    printf("0xFF = %d, 0x10 = %d, 0x80 = %d\n", 0xFF, 0x10, 0x80);

    printf("\n=== Типи фіксованого розміру ===\n");
    printf("uint8_t: %d байт, 0..%u\n", (int)sizeof(uint8_t), (unsigned)UINT8_MAX);
    printf("uint16_t: %d байти, 0..%u\n", (int)sizeof(uint16_t), (unsigned)UINT16_MAX);
    printf("int16_t: %d байти, %d..%d\n", (int)sizeof(int16_t), INT16_MIN, INT16_MAX);
    uint8_t full = 255;
    full = (uint8_t)(full + 1); /* переповнення: по колу до 0 */
    printf("uint8_t 255 + 1 = %u\n", full);
    uint8_t letter = 65;
    printf("uint8_t 65 через %%c: %c, через %%u: %u\n", letter, letter);
    uint16_t alt = 1234;
    printf("uint16_t через PRIu16: %" PRIu16 "\n", alt);

    printf("\n=== Бітові операції (a = 1100 1010, b = 1010 0110) ===\n");
    uint8_t a = 0xCA;
    uint8_t b = 0xA6;
    print_bin("a & b  = ", (uint8_t)(a & b));
    print_bin("a | b  = ", (uint8_t)(a | b));
    print_bin("a ^ b  = ", (uint8_t)(a ^ b));
    print_bin("~a     = ", (uint8_t)~a);
    print_bin("a << 2 = ", (uint8_t)(a << 2));
    print_bin("a >> 3 = ", (uint8_t)(a >> 3));
    printf("~a без приведення до uint8_t: %d (бо a спершу стає int!)\n", ~a);

    printf("\n=== Прапорці статусу ===\n");
    uint8_t status = 0;
    print_status("старт", status);
    status |= FLAG_GPS_OK; /* встановити біт */
    print_status("GPS зловив", status);
    status |= FLAG_ARMED;
    print_status("мотори активовано", status);
    status |= FLAG_BATT_LOW;
    print_status("заряд низький", status);
    status &= (uint8_t)~FLAG_GPS_OK; /* скинути біт */
    print_status("GPS втрачено", status);
    status ^= FLAG_FAILSAFE; /* перемкнути біт */
    print_status("увімкнено failsafe", status);
    bool can_fly = (status & FLAG_ARMED) && (status & FLAG_GPS_OK);
    printf("Можна летіти по точках? %s\n", can_fly ? "так" : "ні");

    printf("\n=== Поле з кількох бітів: режим польоту у старших 4 бітах ===\n");
    uint8_t reg = 0x53; /* 0101 0011: режим 5, прапорці 0011 */
    to_binary(reg, bin);
    char low[10];
    to_binary((uint8_t)(reg & 0x0Fu), low);
    printf("регістр %s: режим = %u, прапорці = %s\n", bin, (reg >> 4) & 0x0Fu, low);

    printf("\n=== Пакування в байти (little-endian) ===\n");
    uint8_t packet[2];
    write_u16_le(packet, alt);
    printf("1234 = 0x%04X -> байти: 0x%02X 0x%02X\n", alt, packet[0], packet[1]);
    printf("прочитали назад: %u\n", read_u16_le(packet));

    printf("\n=== Контрольні суми ===\n");
    uint8_t data[] = {0x01, 0x02, 0x03, 0xF0};
    printf("XOR {01 02 03 F0} = 0x%02X\n", xor_checksum(data, sizeof(data)));
    const char *test = "123456789";
    printf("CRC8(\"123456789\") = 0x%02X (еталон 0xF4)\n",
           crc8((const uint8_t *)test, strlen(test)));
    data[1] = 0x03; /* "пошкодили" один біт */
    printf("один біт змінився: XOR = 0x%02X, CRC8 = 0x%02X\n", xor_checksum(data, sizeof(data)),
           crc8(data, sizeof(data)));

    printf("\n=== Бітові поля і вирівнювання ===\n");
    StatusBits sb = {0};
    sb.armed = 1;
    sb.mode = 5;
    printf("StatusBits: armed=%u mode=%u, sizeof = %d байти\n", sb.armed, sb.mode,
           (int)sizeof(sb));
    printf("PaddedPacket: даних 4 байти, а sizeof = %d (компілятор додав вирівнювання)\n",
           (int)sizeof(PaddedPacket));
    printf("offsetof(alt_dm) = %d, offsetof(battery) = %d\n",
           (int)offsetof(PaddedPacket, alt_dm), (int)offsetof(PaddedPacket, battery));
    return 0;
}
