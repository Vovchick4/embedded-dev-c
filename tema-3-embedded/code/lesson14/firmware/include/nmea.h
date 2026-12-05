/*
 * nmea.h — власний маленький парсер NMEA 0183 для GPS (без TinyGPS++).
 * Розуміє RMC (час, статус, координати, швидкість) і GGA (якість фіксу, супутники, висота)
 * від будь-якого «talker»: $GP (GPS), $GN (кілька систем), $GL (ГЛОНАСС)...
 * Чистий C без HAL — збирається і тестується на ПК.
 */
#ifndef NMEA_H
#define NMEA_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define NMEA_MAX_LINE 96U       /* стандарт: до 82 символів + запас */

typedef struct {
    bool rmc_valid;             /* RMC: статус 'A' (дані дійсні) */
    uint8_t hour, minute, second;
    int32_t lat_e7;             /* широта * 10^7, північ «+» (50.4501° = 504501000) */
    int32_t lon_e7;             /* довгота * 10^7, схід «+» */
    uint32_t speed_knots_x100;  /* швидкість у сотих вузла (1 вузол = 0.514 м/с) */
    uint8_t fix_quality;        /* GGA: 0 = немає фіксу, 1 = GPS, 2 = DGPS ... */
    uint8_t sats;               /* GGA: супутників у розв'язку */
    int32_t alt_cm;             /* GGA: висота над рівнем моря, см */
} GpsFix;

/* Збирач рядка з окремих байтів (байти приходять з UART по одному) */
typedef struct {
    char buf[NMEA_MAX_LINE];
    size_t len;
    bool overflow;
} NmeaLine;

void nmea_line_init(NmeaLine *l);
/* Додати символ. true — у l->buf готовий повний рядок "$....*HH" (без \r\n) */
bool nmea_line_feed(NmeaLine *l, char c);

/* Контрольна сума: XOR усіх символів між '$' і '*' дорівнює HH після '*' */
bool nmea_checksum_ok(const char *line);
/* Скопіювати поле номер index (0 = "GNRMC") у out. Повертає довжину або -1, якщо поля немає */
int nmea_field(const char *line, int index, char *out, size_t out_size);
/* "4807.038" + "N" -> 481173000; повертає false для порожнього поля */
bool nmea_parse_coord(const char *value, const char *hemisphere, int32_t *out_e7);
/* Розібрати рядок RMC або GGA і оновити fix. false — не той тип, погана сума або формат */
bool nmea_parse(const char *line, GpsFix *fix);

#endif /* NMEA_H */
