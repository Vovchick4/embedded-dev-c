/*
 * Тема 3, урок 10. Вправи: NMEA (сума, координати, RMC), кути з акселерометра, висота, курс, компенсація BMP280.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

#define PI 3.14159265358979323846

/* Вправа 1 (★★): перевірити контрольну суму NMEA-рядка "$....*HH":
   XOR усіх символів МІЖ '$' і '*' має дорівнювати числу HH (дві hex-цифри, великі або малі).
   Немає '$' на початку, немає '*' або цифр після нього — false. */
static bool nmea_checksum_ok(const char *line)
{
    if (line[0] != '$') {
        return false;
    }
    uint8_t sum = 0;
    const char *p = line + 1;
    while (*p != '\0' && *p != '*') {
        sum ^= (uint8_t)*p++;
    }
    if (*p != '*') {
        return false;
    }
    unsigned v = 0;
    for (int i = 1; i <= 2; i++) {
        char c = p[i];
        unsigned d;
        if (c >= '0' && c <= '9') {
            d = (unsigned)(c - '0');
        } else if (c >= 'A' && c <= 'F') {
            d = (unsigned)(c - 'A' + 10);
        } else if (c >= 'a' && c <= 'f') {
            d = (unsigned)(c - 'a' + 10);
        } else {
            return false;
        }
        v = v * 16U + d;
    }
    return v == sum;
}

/* Вправа 2 (★★): NMEA пише координати як ГГММ.ммммм (градуси і мінути): "5027.00600" = 50° 27.006'.
   Переведи в градуси * 10^7 (ціле, як у прошивці і MAVLink): 50 + 27.006 / 60 = 50.4501 -> 504501000.
   Півкуля "S" або "W" — від'ємне. Порожнє поле -> 0. Можна через double: strtod + округлення. */
static int32_t nmea_to_e7(const char *value, const char *hemisphere)
{
    if (value[0] == '\0') {
        return 0;
    }
    double raw = strtod(value, NULL);
    double deg = floor(raw / 100.0);
    double minutes = raw - deg * 100.0;
    double e7 = (deg + minutes / 60.0) * 1e7;
    int32_t r = (int32_t)(e7 + 0.5);
    if (hemisphere[0] == 'S' || hemisphere[0] == 'W') {
        r = -r;
    }
    return r;
}

/* Вправа 3 (★★★): розібрати $GNRMC (або $GPRMC). Поля після розрізання за комами:
   0 "GNRMC", 1 час, 2 статус (A = дійсні, V = немає фіксу), 3 широта, 4 N/S, 5 довгота, 6 E/W,
   7 швидкість у вузлах, ... Повертай true лише якщо: сума правильна, тип закінчується на "RMC",
   статус 'A'. Тоді заповни *lat_e7, *lon_e7 і *speed_kmh (1 вузол = 1.852 км/год).
   Увага: порожні поля (",,") strtok пропускає — тому розрізай вручну (strchr). */
static bool parse_rmc(const char *line, int32_t *lat_e7, int32_t *lon_e7, double *speed_kmh)
{
    if (!nmea_checksum_ok(line)) {
        return false;
    }
    char f[8][24];
    int count = 0;
    const char *p = line + 1;
    while (count < 8) {
        const char *end = p;
        while (*end != ',' && *end != '*' && *end != '\0') {
            end++;
        }
        size_t n = (size_t)(end - p);
        if (n >= sizeof f[0]) {
            return false;
        }
        memcpy(f[count], p, n);
        f[count][n] = '\0';
        count++;
        if (*end != ',') {
            break;
        }
        p = end + 1;
    }
    if (count < 8 || strlen(f[0]) != 5 || strcmp(f[0] + 2, "RMC") != 0 || f[2][0] != 'A') {
        return false;
    }
    *lat_e7 = nmea_to_e7(f[3], f[4]);
    *lon_e7 = nmea_to_e7(f[5], f[6]);
    *speed_kmh = strtod(f[7], NULL) * 1.852;
    return true;
}

/* Вправа 4 (★★): кути нахилу з акселерометра (в градусах), коли дрон не прискорюється:
   roll = atan2(ay, az),  pitch = atan2(-ax, sqrt(ay*ay + az*az)). Радіани -> градуси: * 180 / PI. */
static void accel_angles(double ax, double ay, double az, double *roll, double *pitch)
{
    *roll = atan2(ay, az) * 180.0 / PI;
    *pitch = atan2(-ax, sqrt(ay * ay + az * az)) * 180.0 / PI;
}

/* Вправа 5 (★★): висота з тиску (барометрична формула), метри:
   h = 44330 * (1 - (p / p0)^(1 / 5.255)). Одиниці p і p0 однакові (гПа або Па). p0 <= 0 -> 0. */
static double altitude_from_pressure(double p, double p0)
{
    if (p0 <= 0.0) {
        return 0.0;
    }
    return 44330.0 * (1.0 - pow(p / p0, 1.0 / 5.255));
}

/* Вправа 6 (★★): курс з магнітометра (модуль лежить горизонтально), градуси 0..360 (360 -> 0):
   heading = atan2(y, x) у градусах + схилення declination; загорни в [0, 360). */
static double heading_deg(double x, double y, double declination)
{
    double h = atan2(y, x) * 180.0 / PI + declination;
    while (h < 0.0) {
        h += 360.0;
    }
    while (h >= 360.0) {
        h -= 360.0;
    }
    return h;
}

/* Вправа 7 (★★★): компенсація BMP280 — цілочисельні формули з даташиту Bosch (розд. 8.2).
   Датчик віддає «сирі» adc_t і adc_p; без калібрувальних коефіцієнтів (регістри 0x88..0x9F) вони
   нічого не означають. Температура (соті °C) і t_fine:
     var1 = (((adc_t >> 3) - (T1 << 1)) * T2) >> 11;
     var2 = (((((adc_t >> 4) - T1) * ((adc_t >> 4) - T1)) >> 12) * T3) >> 14;
     t_fine = var1 + var2;   T = (t_fine * 5 + 128) >> 8;
   Тиск (Па * 256, 64-бітна версія):
     var1 = t_fine - 128000;  var2 = var1 * var1 * P6;  var2 += (var1 * P5) << 17;  var2 += P4 << 35;
     var1 = ((var1 * var1 * P3) >> 8) + ((var1 * P2) << 12);  var1 = ((1 << 47) + var1) * P1 >> 33;
     якщо var1 == 0 -> 0;  p = 1048576 - adc_p;  p = ((p << 31) - var2) * 3125 / var1;
     var1 = (P9 * (p >> 13) * (p >> 13)) >> 25;  var2 = (P8 * p) >> 19;  p = ((p + var1 + var2) >> 8) + (P7 << 4);
   Усе для тиску — у int64_t. Зсув ВЛІВО від'ємного числа в C — невизначена поведінка,
   тому «<< n» пиши як множення на (1 << n), наприклад * 4096 замість << 12. */
typedef struct {
    uint16_t T1;
    int16_t T2, T3;
    uint16_t P1;
    int16_t P2, P3, P4, P5, P6, P7, P8, P9;
} Bmp280Calib;

static int32_t bmp280_temp(const Bmp280Calib *c, int32_t adc_t, int32_t *t_fine)
{
    int32_t var1 = (((adc_t >> 3) - ((int32_t)c->T1 * 2)) * (int32_t)c->T2) >> 11;
    int32_t d = (adc_t >> 4) - (int32_t)c->T1;
    int32_t var2 = (((d * d) >> 12) * (int32_t)c->T3) >> 14;
    *t_fine = var1 + var2;
    return (*t_fine * 5 + 128) >> 8;
}

static uint32_t bmp280_pressure(const Bmp280Calib *c, int32_t adc_p, int32_t t_fine)
{
    int64_t var1 = (int64_t)t_fine - 128000;
    int64_t var2 = var1 * var1 * (int64_t)c->P6;
    var2 = var2 + var1 * (int64_t)c->P5 * 131072;
    var2 = var2 + (int64_t)c->P4 * 34359738368LL;
    var1 = ((var1 * var1 * (int64_t)c->P3) >> 8) + var1 * (int64_t)c->P2 * 4096;
    var1 = ((140737488355328LL + var1) * (int64_t)c->P1) >> 33;
    if (var1 == 0) {
        return 0;
    }
    int64_t p = 1048576 - adc_p;
    p = ((p * 2147483648LL - var2) * 3125) / var1;
    var1 = ((int64_t)c->P9 * (p >> 13) * (p >> 13)) >> 25;
    var2 = ((int64_t)c->P8 * p) >> 19;
    p = ((p + var1 + var2) >> 8) + (int64_t)c->P7 * 16;
    return (uint32_t)p;
}

int main(void)
{
    check(nmea_checksum_ok("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"), "1: класичний GGA *47");
    check(nmea_checksum_ok("$GNRMC,083559.00,A,5027.00600,N,03031.40400,E,0.052,,291126,,,A*63"), "1: GNRMC *63");
    check(!nmea_checksum_ok("$GNRMC,083559.00,A,5027.00600,N,03031.40400,E,0.052,,291126,,,A*64"), "1: зіпсована сума");
    check(!nmea_checksum_ok("$GNRMC,083559.00,A,5027.00700,N,03031.40400,E,0.052,,291126,,,A*63"),
          "1: зіпсований символ даних");
    check(!nmea_checksum_ok("GNRMC,083559.00*63"), "1: немає '$'");
    check(!nmea_checksum_ok("$GNRMC,083559.00"), "1: немає '*'");
    check(!nmea_checksum_ok(""), "1: порожній рядок");

    check(nmea_to_e7("5027.00600", "N") == 504501000, "2: широта Києва");
    check(nmea_to_e7("03031.40400", "E") == 305234000, "2: довгота Києва");
    check(nmea_to_e7("3352.12800", "S") == -338688000, "2: південна півкуля — мінус");
    check(nmea_to_e7("", "N") == 0, "2: порожньо -> 0");

    int32_t lat = 0;
    int32_t lon = 0;
    double spd = 0.0;
    bool ok = parse_rmc("$GNRMC,083559.00,A,5027.00600,N,03031.40400,E,0.052,,291126,,,A*63", &lat, &lon, &spd);
    check(ok && lat == 504501000 && lon == 305234000, "3: координати з RMC");
    check(ok && near(spd, 0.0963, 1e-3), "3: 0.052 вузла = 0.096 км/год");
    check(!parse_rmc("$GNRMC,083600.00,V,,,,,,,291126,,,N*61", &lat, &lon, &spd), "3: статус V (немає фіксу) -> false");
    check(!parse_rmc("$GNRMC,083559.00,A,5027.00600,N,03031.40400,E,0.052,,291126,,,A*00", &lat, &lon, &spd),
          "3: погана сума -> false");
    check(!parse_rmc("$GNGGA,083559.00,5027.00600,N,03031.40400,E,1,09,0.95,179.3,M,27.1,M,,*4A", &lat, &lon, &spd),
          "3: це GGA, а не RMC -> false");

    double roll = 0.0;
    double pitch = 0.0;
    accel_angles(0.0, 0.0, 1.0, &roll, &pitch);
    check(near(roll, 0.0, 1e-6) && near(pitch, 0.0, 1e-6), "4: лежить рівно -> 0, 0");
    accel_angles(0.0, 1.0, 0.0, &roll, &pitch);
    check(near(roll, 90.0, 1e-6), "4: на боці -> крен 90");
    accel_angles(-0.5, 0.0, 0.8660254, &roll, &pitch);
    check(near(pitch, 30.0, 0.01) && near(roll, 0.0, 1e-6), "4: ніс угору на 30 градусів");

    check(near(altitude_from_pressure(1013.25, 1013.25), 0.0, 1e-9), "5: той самий тиск -> 0 м");
    check(near(altitude_from_pressure(1001.0, 1013.25), 102.49, 0.05), "5: мінус 12.25 гПа ~ +102 м");
    check(near(altitude_from_pressure(89900.0, 101325.0), 997.8, 0.5), "5: у Па: ~1 км");
    check(altitude_from_pressure(1000.0, 0.0) == 0.0, "5: p0 = 0 -> 0");

    check(near(heading_deg(1.0, 0.0, 0.0), 0.0, 1e-9), "6: x вперед -> 0");
    check(near(heading_deg(0.0, 1.0, 0.0), 90.0, 1e-9), "6: 90");
    check(near(heading_deg(0.0, -1.0, 0.0), 270.0, 1e-9), "6: -90 -> 270");
    check(near(heading_deg(1.0, -0.01, 8.0), 7.427, 0.01), "6: схилення +8");
    check(near(heading_deg(1.0, 0.0, -8.0), 352.0, 1e-9), "6: від'ємний результат загортається");

    /* Приклад з даташиту Bosch BMP280: коефіцієнти і сирі значення -> 25.08 °C, ~100653 Па */
    const Bmp280Calib cal = {27504, 26435, -1000, 36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000};
    int32_t t_fine = 0;
    int32_t t = bmp280_temp(&cal, 519888, &t_fine);
    check(t == 2508 && t_fine == 128422, "7: температура 25.08 °C, t_fine = 128422");
    uint32_t p = bmp280_pressure(&cal, 415148, t_fine);
    check(p == 25767233U, "7: тиск 25767233 / 256 = 100653.25 Па (формат Q24.8)");
    Bmp280Calib zero = cal;
    zero.P1 = 0;
    check(bmp280_pressure(&zero, 415148, t_fine) == 0, "7: P1 = 0 -> захист від ділення на нуль");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
