#include "nmea.h"

#include <string.h>

void nmea_line_init(NmeaLine *l)
{
    l->len = 0;
    l->overflow = false;
}

bool nmea_line_feed(NmeaLine *l, char c)
{
    if (c == '$') {                     /* початок нового речення — усе попереднє відкидаємо */
        l->len = 0;
        l->overflow = false;
    }
    if (c == '\r') {
        return false;
    }
    if (c == '\n') {
        bool ready = (l->len > 0 && !l->overflow && l->buf[0] == '$');
        l->buf[ready ? l->len : 0] = '\0';
        l->len = 0;
        l->overflow = false;
        return ready;
    }
    if (l->len + 1U >= NMEA_MAX_LINE) {  /* +1 для '\0' */
        l->overflow = true;
        return false;
    }
    l->buf[l->len++] = c;
    return false;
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

bool nmea_checksum_ok(const char *line)
{
    if (line[0] != '$') {
        return false;
    }
    uint8_t sum = 0;
    const char *p = line + 1;
    while (*p != '\0' && *p != '*') {
        sum ^= (uint8_t)*p;
        p++;
    }
    if (*p != '*') {
        return false;
    }
    int hi = hex_digit(p[1]);
    int lo = hex_digit(p[2]);
    if (hi < 0 || lo < 0) {
        return false;
    }
    return sum == (uint8_t)(hi * 16 + lo);
}

int nmea_field(const char *line, int index, char *out, size_t out_size)
{
    const char *p = (line[0] == '$') ? line + 1 : line;
    for (int i = 0; i < index; i++) {           /* пропускаємо index ком */
        p = strchr(p, ',');
        if (p == NULL) {
            return -1;
        }
        p++;
    }
    size_t n = 0;
    while (p[n] != '\0' && p[n] != ',' && p[n] != '*') {
        n++;
    }
    if (n + 1U > out_size) {
        return -1;
    }
    memcpy(out, p, n);
    out[n] = '\0';
    return (int)n;
}

/* "123.45" -> 12345 при decimals = 2; ціла частина і до decimals знаків дробу. false — не число */
static bool parse_fixed(const char *s, int decimals, int32_t *out)
{
    bool neg = false;
    if (*s == '-') {
        neg = true;
        s++;
    }
    if (*s == '\0') {
        return false;
    }
    int32_t v = 0;
    while (*s >= '0' && *s <= '9') {
        v = v * 10 + (*s - '0');
        s++;
    }
    int got = 0;
    if (*s == '.') {
        s++;
        while (*s >= '0' && *s <= '9') {
            if (got < decimals) {
                v = v * 10 + (*s - '0');
                got++;
            }
            s++;
        }
    }
    if (*s != '\0') {
        return false;
    }
    for (; got < decimals; got++) {
        v *= 10;
    }
    *out = neg ? -v : v;
    return true;
}

bool nmea_parse_coord(const char *value, const char *hemisphere, int32_t *out_e7)
{
    int32_t v = 0;                               /* ddmm.mmmmm * 10^5 */
    if (!parse_fixed(value, 5, &v) || v < 0) {
        return false;
    }
    int32_t deg = v / 10000000;                  /* 10^5 (дріб) * 100 (хвилини) */
    int32_t minutes_e5 = v % 10000000;           /* хвилини * 10^5 */
    /* градуси * 10^7 = хвилини * 10^5 * 100 / 60 */
    int32_t e7 = deg * 10000000 + (int32_t)((int64_t)minutes_e5 * 5 / 3);
    if (hemisphere[0] == 'S' || hemisphere[0] == 'W') {
        e7 = -e7;
    } else if (hemisphere[0] != 'N' && hemisphere[0] != 'E') {
        return false;
    }
    *out_e7 = e7;
    return true;
}

static bool parse_rmc(const char *line, GpsFix *fix)
{
    char f[16];
    char h[4];
    int32_t v = 0;
    /* 1 час hhmmss.ss, 2 статус A/V, 3-4 широта, 5-6 довгота, 7 швидкість (вузли) */
    if (nmea_field(line, 1, f, sizeof f) >= 6) {
        fix->hour = (uint8_t)((f[0] - '0') * 10 + (f[1] - '0'));
        fix->minute = (uint8_t)((f[2] - '0') * 10 + (f[3] - '0'));
        fix->second = (uint8_t)((f[4] - '0') * 10 + (f[5] - '0'));
    }
    if (nmea_field(line, 2, f, sizeof f) < 0) {
        return false;
    }
    fix->rmc_valid = (f[0] == 'A');
    if (!fix->rmc_valid) {
        return true;            /* рядок коректний, просто фіксу ще немає */
    }
    if (nmea_field(line, 3, f, sizeof f) > 0 && nmea_field(line, 4, h, sizeof h) > 0) {
        nmea_parse_coord(f, h, &fix->lat_e7);
    }
    if (nmea_field(line, 5, f, sizeof f) > 0 && nmea_field(line, 6, h, sizeof h) > 0) {
        nmea_parse_coord(f, h, &fix->lon_e7);
    }
    if (nmea_field(line, 7, f, sizeof f) > 0 && parse_fixed(f, 2, &v) && v >= 0) {
        fix->speed_knots_x100 = (uint32_t)v;
    }
    return true;
}

static bool parse_gga(const char *line, GpsFix *fix)
{
    char f[16];
    int32_t v = 0;
    /* 6 якість фіксу, 7 кількість супутників, 9 висота (м) */
    if (nmea_field(line, 6, f, sizeof f) > 0 && parse_fixed(f, 0, &v)) {
        fix->fix_quality = (uint8_t)v;
    }
    if (nmea_field(line, 7, f, sizeof f) > 0 && parse_fixed(f, 0, &v)) {
        fix->sats = (uint8_t)v;
    }
    if (nmea_field(line, 9, f, sizeof f) > 0 && parse_fixed(f, 2, &v)) {
        fix->alt_cm = v;
    }
    return true;
}

bool nmea_parse(const char *line, GpsFix *fix)
{
    if (!nmea_checksum_ok(line)) {
        return false;
    }
    char type[8];
    if (nmea_field(line, 0, type, sizeof type) != 5) {   /* "GNRMC": 2 букви talker + 3 тип */
        return false;
    }
    if (strcmp(type + 2, "RMC") == 0) {
        return parse_rmc(line, fix);
    }
    if (strcmp(type + 2, "GGA") == 0) {
        return parse_gga(line, fix);
    }
    return false;
}
