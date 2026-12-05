#include "nmea.h"

#include <stdlib.h>
#include <string.h>

#define GGA_FIELDS 15

int nmea_checksum(const char *sentence)
{
    if (sentence[0] != '$') {
        return -1;
    }
    unsigned sum = 0;
    const char *p = sentence + 1;
    while (*p != '\0' && *p != '*') {
        sum ^= (unsigned char)*p;
        p++;
    }
    if (*p != '*') {
        return -1;
    }
    return (int)sum;
}

static int hex_digit(char c)
{
    if (c >= '0' && c <= '9') {
        return c - '0';
    }
    if (c >= 'A' && c <= 'F') {
        return c - 'A' + 10;
    }
    if (c >= 'a' && c <= 'f') {
        return c - 'a' + 10;
    }
    return -1;
}

bool nmea_checksum_ok(const char *sentence)
{
    int sum = nmea_checksum(sentence);
    if (sum < 0) {
        return false;
    }
    const char *star = strchr(sentence, '*');
    int high = hex_digit(star[1]);
    int low = high < 0 ? -1 : hex_digit(star[2]);
    if (low < 0) {
        return false;
    }
    // після двох цифр може бути тільки кінець рядка або \r\n
    const char *rest = star + 3;
    if (!(rest[0] == '\0' || (rest[0] == '\r' && rest[1] == '\n' && rest[2] == '\0'))) {
        return false;
    }
    return high * 16 + low == sum;
}

// Число з поля цілком (порожнє поле — 0). Сміття в полі — false.
static bool parse_double(const char *field, double *out)
{
    if (field[0] == '\0') {
        *out = 0.0;
        return true;
    }
    char *end = NULL;
    *out = strtod(field, &end);
    return *end == '\0';
}

static bool parse_int(const char *field, int *out)
{
    if (field[0] == '\0') {
        *out = 0;
        return true;
    }
    char *end = NULL;
    long value = strtol(field, &end, 10);
    if (*end != '\0' || value < 0 || value > 1000) {
        return false;
    }
    *out = (int)value;
    return true;
}

// "ddmm.mmmm" (або "dddmm.mmmm") + півкуля -> градуси. Порожньо — 0.
static bool parse_coordinate(const char *value, const char *hemisphere, char positive, char negative,
                             double *out)
{
    if (value[0] == '\0' && hemisphere[0] == '\0') {
        *out = 0.0;
        return true;
    }
    double raw = 0.0;
    if (!parse_double(value, &raw) || raw < 0.0 || hemisphere[1] != '\0') {
        return false;
    }
    int degrees = (int)(raw / 100.0);
    double minutes = raw - degrees * 100.0;
    if (minutes >= 60.0) {
        return false;
    }
    double result = degrees + minutes / 60.0;
    if (hemisphere[0] == negative) {
        result = -result;
    } else if (hemisphere[0] != positive) {
        return false;
    }
    *out = result;
    return true;
}

bool nmea_parse_gga(const char *sentence, GgaFix *out)
{
    size_t len = strlen(sentence);
    if (len > NMEA_MAX_LEN + 2 || !nmea_checksum_ok(sentence)) {  // +2 — можливі \r\n
        return false;
    }
    char buf[NMEA_MAX_LEN + 3];
    memcpy(buf, sentence, len + 1);
    *strchr(buf, '*') = '\0';  // далі працюємо тільки з полями

    // Ділимо по комах самі: strtok пропускає порожні поля, а в NMEA вони значущі.
    char *fields[GGA_FIELDS];
    int count = 0;
    char *p = buf;
    while (count < GGA_FIELDS) {
        fields[count++] = p;
        char *comma = strchr(p, ',');
        if (comma == NULL) {
            break;
        }
        *comma = '\0';
        p = comma + 1;
    }
    if (count < 10 || strlen(fields[0]) != 6 || strcmp(fields[0] + 3, "GGA") != 0) {
        return false;
    }

    GgaFix fix;
    if (!parse_coordinate(fields[2], fields[3], 'N', 'S', &fix.lat_deg) ||
        !parse_coordinate(fields[4], fields[5], 'E', 'W', &fix.lon_deg) || !parse_int(fields[6], &fix.fix_quality) ||
        !parse_int(fields[7], &fix.satellites) || !parse_double(fields[9], &fix.altitude_m)) {
        return false;
    }
    if (fix.fix_quality > 0 && (fields[2][0] == '\0' || fields[4][0] == '\0')) {
        return false;  // кажуть "є фіксація", а координат немає
    }
    *out = fix;
    return true;
}
