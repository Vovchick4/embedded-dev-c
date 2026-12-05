/* Урок 8. Розв'язки вправ: вектори, координати, широта і довгота
 * Збірка: gcc -std=c11 -Wall -Wextra lesson08_exercises.c -o sol -lm && ./sol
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
#define METERS_PER_DEG_LAT 111320.0

typedef struct {
    double x; /* північ, м */
    double y; /* схід, м */
} Vec2;

typedef struct {
    double lat;
    double lon;
} GeoPoint;

typedef struct {
    int row; /* росте на південь */
    int col; /* росте на схід */
} Cell;

/* Вправа 1 (★). Переведення градусів у радіани і назад. Використай PI. */
double deg_to_rad(double deg)
{
    return deg * PI / 180.0;
}

double rad_to_deg(double rad)
{
    return rad * 180.0 / PI;
}

/* Вправа 2 (★). Сума двох векторів і довжина вектора (теорема Піфагора, sqrt з math.h). */
Vec2 vec_add(Vec2 a, Vec2 b)
{
    return (Vec2){a.x + b.x, a.y + b.y};
}

double vec_length(Vec2 a)
{
    return sqrt(a.x * a.x + a.y * a.y);
}

/* Вправа 3 (★★). Одиничний вектор того самого напрямку (довжина 1).
 * Для нульового вектора поверни {0, 0} — ділити на нуль не можна. */
Vec2 vec_normalize(Vec2 a)
{
    double len = vec_length(a);
    if (len == 0.0) {
        return (Vec2){0.0, 0.0};
    }
    return (Vec2){a.x / len, a.y / len};
}

/* Вправа 4 (★★). Зсунути GPS-точку на north і east метрів.
 * lat += north / 111320;  lon += east / (111320 * cos(lat у радіанах)).
 * Від'ємні north/east — рух на південь/захід. */
GeoPoint offset_meters(GeoPoint p, double north, double east)
{
    GeoPoint r;
    r.lat = p.lat + north / METERS_PER_DEG_LAT;
    r.lon = p.lon + east / (METERS_PER_DEG_LAT * cos(deg_to_rad(p.lat)));
    return r;
}

/* Вправа 5 (★★). Зворотна задача: на скільки метрів точка p на північ (x) і на схід (y)
 * від home. Для довготи використовуй cos широти home. */
Vec2 to_north_east(GeoPoint home, GeoPoint p)
{
    double north = (p.lat - home.lat) * METERS_PER_DEG_LAT;
    double east = (p.lon - home.lon) * METERS_PER_DEG_LAT * cos(deg_to_rad(home.lat));
    return (Vec2){north, east};
}

/* Вправа 6 (★★★). Клітинка карти з уроку 6 -> GPS-точка її центру.
 * origin — GPS центру клітинки (0, 0) (північно-західний кут карти), cell_size_m — розмір клітинки.
 * Пам'ятай: row росте на ПІВДЕНЬ (north = -row * size), col — на СХІД (east = col * size). */
GeoPoint cell_to_geo(GeoPoint origin, double cell_size_m, Cell c)
{
    double north = -c.row * cell_size_m;
    double east = c.col * cell_size_m;
    return offset_meters(origin, north, east);
}

int main(void)
{
    check(near(deg_to_rad(180.0), PI, 1e-12), "1: 180 град = PI рад");
    check(near(deg_to_rad(-90.0), -PI / 2, 1e-12), "1: -90 град");
    check(near(rad_to_deg(PI / 4), 45.0, 1e-9), "1: PI/4 рад = 45 град");

    Vec2 s = vec_add((Vec2){1.5, -2.0}, (Vec2){0.5, 5.0});
    check(near(s.x, 2.0, 1e-12) && near(s.y, 3.0, 1e-12), "2: {1.5,-2} + {0.5,5} = {2,3}");
    check(near(vec_length((Vec2){3.0, 4.0}), 5.0, 1e-12), "2: довжина {3,4} = 5");
    check(near(vec_length((Vec2){-6.0, -8.0}), 10.0, 1e-12), "2: від'ємні компоненти");
    check(near(vec_length((Vec2){0.0, 0.0}), 0.0, 1e-12), "2: нульовий вектор");

    Vec2 n = vec_normalize((Vec2){0.0, -7.0});
    check(near(n.x, 0.0, 1e-12) && near(n.y, -1.0, 1e-12), "3: {0,-7} -> {0,-1} (на захід)");
    Vec2 n2 = vec_normalize((Vec2){30.0, 40.0});
    check(near(n2.x, 0.6, 1e-12) && near(n2.y, 0.8, 1e-12), "3: {30,40} -> {0.6,0.8}");
    Vec2 z = vec_normalize((Vec2){0.0, 0.0});
    check(near(z.x, 0.0, 1e-12) && near(z.y, 0.0, 1e-12), "3: нульовий -> {0,0}");

    GeoPoint home = {50.4501, 30.5234};
    GeoPoint p = offset_meters(home, 1113.2, 0.0);
    check(near(p.lat, 50.4601, 1e-9) && near(p.lon, 30.5234, 1e-12),
          "4: 1113.2 м на північ = +0.01 град");
    GeoPoint eq = offset_meters((GeoPoint){0.0, 10.0}, 0.0, -111320.0);
    check(near(eq.lon, 9.0, 1e-9), "4: на екваторі 111320 м на захід = -1 град");
    GeoPoint q = offset_meters(home, 0.0, 708.83);
    check(near(q.lon, 30.5334, 1e-5), "4: на широті Києва 708.83 м на схід ≈ +0.01 град");

    Vec2 ne = to_north_east(home, offset_meters(home, -250.0, 400.0));
    check(near(ne.x, -250.0, 1e-6) && near(ne.y, 400.0, 1e-6), "5: туди і назад: -250 м, 400 м");
    Vec2 zero = to_north_east(home, home);
    check(near(zero.x, 0.0, 1e-9) && near(zero.y, 0.0, 1e-9), "5: та сама точка -> 0, 0");

    GeoPoint c00 = cell_to_geo(home, 10.0, (Cell){0, 0});
    check(near(c00.lat, home.lat, 1e-12) && near(c00.lon, home.lon, 1e-12),
          "6: клітинка (0,0) = origin");
    GeoPoint c30 = cell_to_geo(home, 10.0, (Cell){3, 0});
    check(c30.lat < home.lat && near((home.lat - c30.lat) * METERS_PER_DEG_LAT, 30.0, 1e-6),
          "6: row = 3 -> на 30 м ПІВДЕННІШЕ");
    GeoPoint c05 = cell_to_geo(home, 10.0, (Cell){0, 5});
    double east_m = (c05.lon - home.lon) * METERS_PER_DEG_LAT * cos(home.lat * PI / 180.0);
    check(near(c05.lat, home.lat, 1e-12) && near(east_m, 50.0, 1e-6),
          "6: col = 5 -> на 50 м східніше");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
