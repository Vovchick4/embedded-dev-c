/*
 * protocol.h — розбір телеметрії на ПК: текстові рядки "TEL,...*HH" і бінарні пакети 0xAA 0x55.
 * Формат описано у firmware/include/telemetry.h — сторони мають збігатися байт у байт.
 */
#ifndef PROTOCOL_H
#define PROTOCOL_H

#include <stddef.h>
#include <stdint.h>

#define RX_PAYLOAD_LEN 24

typedef struct {
    unsigned seq;
    unsigned long time_ms;
    double roll_deg;
    double pitch_deg;
    double alt_m;
    double lat;
    double lon;
    unsigned sats;
    unsigned flags;
} Telemetry;

/* CRC-8/SMBUS (поліном 0x07, старт 0x00) — та сама, що в прошивці */
uint8_t rx_crc8(const uint8_t *data, size_t len);

/* Розбір рядка "TEL,seq,time,roll,pitch,alt,lat,lon,sats,flags*HH" (без '\n' і '\r').
   1 — успіх, 0 — це не телеметрія (ігнорувати), -1 — пошкоджений рядок (CRC або формат). */
int rx_parse_text_line(const char *line, Telemetry *out);

/* Автомат розбору бінарних пакетів: годуємо по байту, він сам шукає 0xAA 0x55 */
typedef struct {
    int state;
    uint8_t buf[1 + RX_PAYLOAD_LEN + 1];   /* LEN + дані + CRC */
    int count;
} BinaryParser;

void rx_binary_init(BinaryParser *p);
/* 1 — готовий пакет у out, -1 — пакет з поганою CRC (відкинуто), 0 — ще збираємо */
int rx_binary_feed(BinaryParser *p, uint8_t b, Telemetry *out);

#endif /* PROTOCOL_H */
