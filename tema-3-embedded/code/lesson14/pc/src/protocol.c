#include "protocol.h"

#include <errno.h>
#include <stdlib.h>
#include <string.h>

uint8_t rx_crc8(const uint8_t *data, size_t len)
{
    uint8_t crc = 0x00;
    for (size_t i = 0; i < len; i++) {
        crc ^= data[i];
        for (int bit = 0; bit < 8; bit++) {
            crc = (crc & 0x80U) ? (uint8_t)((crc << 1) ^ 0x07U) : (uint8_t)(crc << 1);
        }
    }
    return crc;
}

int rx_parse_text_line(const char *line, Telemetry *out)
{
    if (strncmp(line, "TEL,", 4) != 0) {
        return 0;
    }
    const char *star = strchr(line, '*');
    if (star == NULL || strlen(star) != 3) {      /* після '*' рівно дві hex-цифри */
        return -1;
    }
    size_t body_len = (size_t)(star - line);
    char hex[3] = {star[1], star[2], '\0'};
    char *end = NULL;
    long expected = strtol(hex, &end, 16);
    if (end != hex + 2 || expected != rx_crc8((const uint8_t *)line, body_len)) {
        return -1;
    }

    long long v[9];
    int count = 0;
    const char *p = line + 4;
    while (p <= star) {
        if (count == 9) {
            return -1;                             /* зайві поля */
        }
        errno = 0;
        long long x = strtoll(p, &end, 10);
        if (end == p || errno != 0 || (*end != ',' && *end != '*')) {
            return -1;                             /* порожнє поле або не число */
        }
        v[count++] = x;
        p = end + 1;
    }
    if (count != 9) {
        return -1;
    }
    out->seq = (unsigned)v[0];
    out->time_ms = (unsigned long)v[1];
    out->roll_deg = (double)v[2] / 100.0;
    out->pitch_deg = (double)v[3] / 100.0;
    out->alt_m = (double)v[4] / 100.0;
    out->lat = (double)v[5] / 1e7;
    out->lon = (double)v[6] / 1e7;
    out->sats = (unsigned)v[7];
    out->flags = (unsigned)v[8];
    return 1;
}

static uint16_t get_u16(const uint8_t *p)
{
    return (uint16_t)(p[0] | (p[1] << 8));
}

static uint32_t get_u32(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static void decode(const uint8_t *p, Telemetry *out)
{
    out->seq = get_u16(p + 0);
    out->time_ms = get_u32(p + 2);
    out->roll_deg = (int16_t)get_u16(p + 6) / 100.0;
    out->pitch_deg = (int16_t)get_u16(p + 8) / 100.0;
    out->alt_m = (int32_t)get_u32(p + 10) / 100.0;
    out->lat = (int32_t)get_u32(p + 14) / 1e7;
    out->lon = (int32_t)get_u32(p + 18) / 1e7;
    out->sats = p[22];
    out->flags = p[23];
}

void rx_binary_init(BinaryParser *p)
{
    p->state = 0;
    p->count = 0;
}

int rx_binary_feed(BinaryParser *p, uint8_t b, Telemetry *out)
{
    switch (p->state) {
    case 0:                                        /* чекаємо 0xAA */
        p->state = (b == 0xAA) ? 1 : 0;
        return 0;
    case 1:                                        /* чекаємо 0x55 */
        p->state = (b == 0x55) ? 2 : (b == 0xAA ? 1 : 0);
        return 0;
    case 2:                                        /* довжина */
        if (b != RX_PAYLOAD_LEN) {
            p->state = (b == 0xAA) ? 1 : 0;
            return 0;
        }
        p->buf[0] = b;
        p->count = 1;
        p->state = 3;
        return 0;
    default:                                       /* дані + CRC */
        p->buf[p->count++] = b;
        if (p->count < 1 + RX_PAYLOAD_LEN + 1) {
            return 0;
        }
        p->state = 0;
        if (rx_crc8(p->buf, 1 + RX_PAYLOAD_LEN) != p->buf[1 + RX_PAYLOAD_LEN]) {
            return -1;
        }
        decode(p->buf + 1, out);
        return 1;
    }
}
