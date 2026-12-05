/* Тема 4, урок 2. Вправи: точка дому для SITL і порти.
 * РОЗВ'ЯЗОК для викладача — усі перевірки мають бути [OK].
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson02_exercises.c -o ex02 -lm && ./ex02
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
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

/* Точка дому SITL: "--home lat,lon,alt,heading" */
typedef struct {
    double lat;
    double lon;
    double alt;
    double heading;
} HomeLoc;

/* ★ Вправа 1. Чи коректна точка дому? Широта -90..90, довгота -180..180,
 * курс від 0 (включно) до 360 (не включно). Висота — будь-яка. */
bool valid_home(const HomeLoc *h)
{
    return h->lat >= -90.0 && h->lat <= 90.0 && h->lon >= -180.0 && h->lon <= 180.0 &&
           h->heading >= 0.0 && h->heading < 360.0;
}

/* ★★ Вправа 2. Розібрати рядок "50.4501,30.5234,180,0" у *out.
 * Рівно 4 числа через кому. Для кожного — strtod(p, &end): якщо end == p, числа немає;
 * після числа має бути ',' (для перших трьох) або кінець рядка (для четвертого).
 * Повернути false, якщо формат неправильний АБО точка некоректна (valid_home). */
bool parse_home(const char *text, HomeLoc *out)
{
    double v[4];
    const char *p = text;
    for (int i = 0; i < 4; i++) {
        char *end = NULL;
        v[i] = strtod(p, &end);
        if (end == p) {
            return false;                 /* на цьому місці не число */
        }
        if (i < 3) {
            if (*end != ',') {
                return false;
            }
            p = end + 1;
        } else if (*end != '\0') {
            return false;                 /* після четвертого числа — зайве */
        }
    }
    HomeLoc h = {v[0], v[1], v[2], v[3]};
    if (!valid_home(&h)) {
        return false;
    }
    *out = h;
    return true;
}

/* ★★ Вправа 3. Зібрати аргумент: "--home 50.4501,30.5234,180,0" у буфер buf розміром size.
 * Числа — через %g. Повернути true, якщо рядок повністю вмістився (snprintf повертає
 * довжину, яку МАВ би рядок). */
bool home_arg(const HomeLoc *h, char *buf, size_t size)
{
    int n = snprintf(buf, size, "--home %g,%g,%g,%g", h->lat, h->lon, h->alt, h->heading);
    return n >= 0 && (size_t)n < size;
}

/* ★★ Вправа 4. TCP-порт у SITL: SERIAL0 -> 5760, SERIAL1 -> 5762, SERIAL2 -> 5763.
 * Кожен наступний екземпляр SITL (параметр -I1, -I2 ...) додає 10.
 * Інший serial_index або instance < 0 — повернути -1. */
int sitl_tcp_port(int serial_index, int instance)
{
    if (instance < 0) {
        return -1;
    }
    int base;
    switch (serial_index) {
    case 0: base = 5760; break;
    case 1: base = 5762; break;
    case 2: base = 5763; break;
    default: return -1;
    }
    return base + 10 * instance;
}

int main(void)
{
    HomeLoc kyiv = {50.4501, 30.5234, 180, 0};
    HomeLoc bad_lat = {91, 30, 0, 0};
    HomeLoc bad_heading = {50, 30, 0, 360};
    check(valid_home(&kyiv), "1: Київ — коректна точка");
    check(!valid_home(&bad_lat), "1: широта 91 — некоректна");
    check(!valid_home(&bad_heading), "1: курс 360 — некоректний (має бути < 360)");

    HomeLoc h = {0, 0, 0, 0};
    bool ok = parse_home("50.4501,30.5234,180,0", &h);
    check(ok && fabs(h.lat - 50.4501) < 1e-9 && fabs(h.lon - 30.5234) < 1e-9 && h.alt == 180.0,
          "2: \"50.4501,30.5234,180,0\" розібрано");
    check(parse_home("-35.363261,149.165230,584,353", &h) && fabs(h.heading - 353) < 1e-9,
          "2: Канберра (від'ємна широта)");
    check(!parse_home("50.4501,30.5234,180", &h), "2: лише 3 числа — помилка");
    check(!parse_home("50.4501,30.5234,180,0,7", &h), "2: 5 чисел — помилка");
    check(!parse_home("50.4501;30.5234;180;0", &h), "2: крапка з комою — помилка");
    check(!parse_home("abc,30,180,0", &h), "2: не число — помилка");
    check(!parse_home("95,30,180,0", &h), "2: широта 95 — помилка");

    char buf[64] = "";
    check(home_arg(&kyiv, buf, sizeof(buf)) && strcmp(buf, "--home 50.4501,30.5234,180,0") == 0,
          "3: --home 50.4501,30.5234,180,0");
    char small[10] = "";
    check(!home_arg(&kyiv, small, sizeof(small)), "3: замалий буфер — false");

    check(sitl_tcp_port(0, 0) == 5760, "4: SERIAL0 -> 5760");
    check(sitl_tcp_port(1, 0) == 5762, "4: SERIAL1 -> 5762");
    check(sitl_tcp_port(1, 2) == 5782, "4: SERIAL1, екземпляр -I2 -> 5782");
    check(sitl_tcp_port(5, 0) == -1, "4: SERIAL5 — немає");
    check(sitl_tcp_port(0, -1) == -1, "4: екземпляр -1 — помилка");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
