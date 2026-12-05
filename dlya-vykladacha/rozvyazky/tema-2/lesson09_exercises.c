/* Урок 9. Розв'язки вправ: відстань, курс, швидкість, ETA
 * Збірка: gcc -std=c11 -Wall -Wextra lesson09_exercises.c -o sol -lm && ./sol
 */

#include <math.h>
#include <stdbool.h>
#include <stdio.h>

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
    return fabs(a - b) < eps;
}

#define PI 3.14159265358979323846
#define EARTH_RADIUS_M 6371000.0

typedef struct {
    double x; /* північ, м */
    double y; /* схід, м */
} Vec2;

typedef struct {
    double lat;
    double lon;
} GeoPoint;

typedef struct {
    GeoPoint pos;
    double time_s;
} TrackPoint;

/* Вправа 1 (★). Відстань між двома точками в локальних метрах (північ, схід) — Піфагор. */
double distance_ne(Vec2 a, Vec2 b)
{
    double dx = b.x - a.x;
    double dy = b.y - a.y;
    return sqrt(dx * dx + dy * dy);
}

/* Вправа 2 (★★). Відстань за формулою гаверсинуса, м (радіус EARTH_RADIUS_M).
 * h = sin²(d_lat/2) + cos(lat1)·cos(lat2)·sin²(d_lon/2);  d = 2R · atan2(√h, √(1−h)).
 * Усі кути — у радіанах! */
double haversine(GeoPoint a, GeoPoint b)
{
    double lat1 = a.lat * PI / 180.0;
    double lat2 = b.lat * PI / 180.0;
    double d_lat = lat2 - lat1;
    double d_lon = (b.lon - a.lon) * PI / 180.0;
    double h = sin(d_lat / 2) * sin(d_lat / 2) +
               cos(lat1) * cos(lat2) * sin(d_lon / 2) * sin(d_lon / 2);
    return 2 * EARTH_RADIUS_M * atan2(sqrt(h), sqrt(1 - h));
}

/* Вправа 3 (★★). Курс з a на b у градусах, ЗАВЖДИ в діапазоні [0, 360).
 * y = sin(d_lon)·cos(lat2);  x = cos(lat1)·sin(lat2) − sin(lat1)·cos(lat2)·cos(d_lon);
 * курс = atan2(y, x) у градусах, потім fmod(deg + 360, 360). */
double bearing(GeoPoint a, GeoPoint b)
{
    double lat1 = a.lat * PI / 180.0;
    double lat2 = b.lat * PI / 180.0;
    double d_lon = (b.lon - a.lon) * PI / 180.0;
    double y = sin(d_lon) * cos(lat2);
    double x = cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(d_lon);
    double deg = atan2(y, x) * 180.0 / PI;
    return fmod(deg + 360.0, 360.0);
}

/* Вправа 4 (★). Довжина маршруту з n точок — сума гаверсинусів між сусідніми точками.
 * Менше двох точок — 0. */
double route_length(const GeoPoint *route, int n)
{
    double total = 0.0;
    for (int i = 1; i < n; i++) {
        total += haversine(route[i - 1], route[i]);
    }
    return total;
}

/* Вправа 5 (★★). Середня швидкість на треку, м/с = довжина треку / (час останньої − час першої).
 * Якщо точок менше двох або тривалість <= 0 — поверни 0. */
double average_speed(const TrackPoint *track, int n)
{
    if (n < 2) {
        return 0.0;
    }
    double duration = track[n - 1].time_s - track[0].time_s;
    if (duration <= 0.0) {
        return 0.0;
    }
    double length = 0.0;
    for (int i = 1; i < n; i++) {
        length += haversine(track[i - 1].pos, track[i].pos);
    }
    return length / duration;
}

/* Вправа 6 (★★★). Скільки секунд лишилось до кінця маршруту.
 * Дрон у точці pos, попереду n точок route (по черзі). Залишок = відстань pos -> route[0]
 * + сума відстаней між точками route. Час = залишок / speed_mps.
 * Якщо speed_mps <= 0 — поверни -1 (не долетимо). Якщо маршрут порожній (n == 0) — 0. */
double eta_seconds(GeoPoint pos, const GeoPoint *route, int n, double speed_mps)
{
    if (speed_mps <= 0.0) {
        return -1.0;
    }
    if (n == 0) {
        return 0.0;
    }
    double remaining = haversine(pos, route[0]) + route_length(route, n);
    return remaining / speed_mps;
}

int main(void)
{
    check(near(distance_ne((Vec2){0, 0}, (Vec2){30, 40}), 50.0, 1e-9), "1: (0,0)-(30,40) = 50 м");
    check(near(distance_ne((Vec2){-10, 5}, (Vec2){-10, 5}), 0.0, 1e-9), "1: та сама точка");
    check(near(distance_ne((Vec2){10, 10}, (Vec2){-50, -70}), 100.0, 1e-9), "1: від'ємні координати");

    GeoPoint home = {50.4501, 30.5234};
    GeoPoint wp = {50.4546, 30.5298};
    check(near(haversine(home, home), 0.0, 1e-6), "2: відстань до себе = 0");
    check(near(haversine((GeoPoint){0, 0}, (GeoPoint){1, 0}), EARTH_RADIUS_M * PI / 180.0, 0.5),
          "2: 1 град по меридіану ≈ 111195 м");
    check(near(haversine(home, (GeoPoint){49.8397, 24.0297}), 467519.0, 50.0),
          "2: Київ — Львів ≈ 467.5 км");
    check(haversine(home, wp) > 0 && near(haversine(home, wp), haversine(wp, home), 1e-9),
          "2: симетрія A->B = B->A");

    check(near(bearing(home, (GeoPoint){50.46, 30.5234}), 0.0, 1e-6), "3: на північ = 0");
    check(near(bearing(home, (GeoPoint){50.44, 30.5234}), 180.0, 1e-6), "3: на південь = 180");
    check(near(bearing((GeoPoint){0, 0}, (GeoPoint){0, 1}), 90.0, 1e-6), "3: на схід = 90");
    check(near(bearing((GeoPoint){0, 0}, (GeoPoint){0, -1}), 270.0, 1e-6), "3: на захід = 270 (не -90!)");

    const GeoPoint route[] = {{0, 0}, {1, 0}, {1, 0}, {2, 0}};
    check(near(route_length(route, 4), 2 * 111194.9, 1.0),
          "4: два градуси по меридіану, повтор точки не заважає");
    check(near(route_length(&home, 1), 0.0, 1e-9) && near(route_length(NULL, 0), 0.0, 1e-9),
          "4: 0 або 1 точка -> 0");

    const TrackPoint track[] = {{{0, 0}, 100.0}, {{0.001, 0}, 110.0}, {{0.002, 0}, 120.0}};
    const TrackPoint same_time[] = {{{0, 0}, 5.0}, {{0.001, 0}, 5.0}};
    check(near(average_speed(track, 3), 222.3898 / 20.0, 0.01), "5: ≈ 11.12 м/с");
    check(near(average_speed(track, 1), 0.0, 1e-9), "5: одна точка -> 0");
    check(near(average_speed(same_time, 2), 0.0, 1e-9), "5: нульова тривалість -> 0");

    const GeoPoint ahead[] = {{0.001, 0}, {0.002, 0}};
    check(near(eta_seconds((GeoPoint){0, 0}, ahead, 2, 10.0), 22.23898, 0.01),
          "6: 222.4 м при 10 м/с ≈ 22.2 с");
    check(near(eta_seconds((GeoPoint){0, 0}, NULL, 0, 10.0), 0.0, 1e-9), "6: маршрут порожній -> 0");
    check(near(eta_seconds((GeoPoint){0, 0}, ahead, 2, 0.0), -1.0, 1e-9), "6: швидкість 0 -> -1");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
