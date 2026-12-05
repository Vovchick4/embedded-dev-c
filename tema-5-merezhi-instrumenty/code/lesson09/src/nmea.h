// Розбір NMEA-речення GGA від GPS-модуля (тема 3, урок 10):
//   $GPGGA,час,широта,N/S,довгота,E/W,якість фіксації,супутники,HDOP,висота,M,...*CS
// CS — XOR усіх символів між '$' і '*', двома шістнадцятковими цифрами.
#ifndef NMEA_H
#define NMEA_H

#include <stdbool.h>

#define NMEA_MAX_LEN 82  // найдовше речення за стандартом NMEA 0183, разом з $ і *CS

typedef struct {
    double lat_deg;     // градуси, південь — від'ємні
    double lon_deg;     // градуси, захід — від'ємні
    int fix_quality;    // 0 — немає фіксації, 1 — GPS, 2 — DGPS ...
    int satellites;
    double altitude_m;  // над рівнем моря
} GgaFix;

// Контрольна сума між '$' і '*' (0..255). Немає '$' на початку або немає '*' — -1.
int nmea_checksum(const char *sentence);

// Чи збігається сума після '*' з порахованою.
bool nmea_checksum_ok(const char *sentence);

// Розібрати GGA. false — не GGA, погана сума, задовге речення або зіпсовані поля.
// Без фіксації (якість 0, порожні координати) — true, fix_quality = 0, координати 0.
bool nmea_parse_gga(const char *sentence, GgaFix *out);

#endif
