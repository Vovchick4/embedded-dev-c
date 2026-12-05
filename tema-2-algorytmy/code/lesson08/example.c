/* Урок 8. Вектори та координатні системи, широта і довгота
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <math.h>
#include <stdio.h>

#define PI 3.14159265358979323846
#define METERS_PER_DEG_LAT 111320.0 /* метрів в одному градусі широти */

/* Вектор на площині. У системі NED: x — північ, y — схід. */
typedef struct {
    double x;
    double y;
} Vec2;

Vec2 vec_add(Vec2 a, Vec2 b)
{
    return (Vec2){a.x + b.x, a.y + b.y};
}

Vec2 vec_sub(Vec2 a, Vec2 b)
{
    return (Vec2){a.x - b.x, a.y - b.y};
}

Vec2 vec_scale(Vec2 a, double k)
{
    return (Vec2){a.x * k, a.y * k};
}

double vec_length(Vec2 a)
{
    return sqrt(a.x * a.x + a.y * a.y);
}

Vec2 vec_normalize(Vec2 a)
{
    double len = vec_length(a);
    if (len == 0.0) {
        return (Vec2){0.0, 0.0}; /* нульовий вектор не має напрямку */
    }
    return (Vec2){a.x / len, a.y / len};
}

/* Точка в системі NED (метри від точки старту) */
typedef struct {
    double north;
    double east;
    double down; /* УВАГА: вниз — додатне. Висота 30 м = down -30 */
} Ned;

typedef struct {
    double lat; /* широта, градуси (+ північ) */
    double lon; /* довгота, градуси (+ схід) */
} GeoPoint;

double deg_to_rad(double deg)
{
    return deg * PI / 180.0;
}

double rad_to_deg(double rad)
{
    return rad * 180.0 / PI;
}

/* Скільки метрів в одному градусі довготи на цій широті */
double meters_per_deg_lon(double lat_deg)
{
    return METERS_PER_DEG_LAT * cos(deg_to_rad(lat_deg));
}

/* Зсунути точку на north/east метрів (для відстаней до кількох км) */
GeoPoint offset_meters(GeoPoint p, double north, double east)
{
    GeoPoint r;
    r.lat = p.lat + north / METERS_PER_DEG_LAT;
    r.lon = p.lon + east / meters_per_deg_lon(p.lat);
    return r;
}

/* Зворотне: на скільки метрів на північ (x) і схід (y) точка p від home */
Vec2 to_north_east(GeoPoint home, GeoPoint p)
{
    double north = (p.lat - home.lat) * METERS_PER_DEG_LAT;
    double east = (p.lon - home.lon) * meters_per_deg_lon(home.lat);
    return (Vec2){north, east};
}

int main(void)
{
    printf("=== Вектори (x = північ, y = схід), м ===\n");
    Vec2 wind = {3.0, 4.0};
    Vec2 flight = {10.0, 0.0};
    Vec2 ground = vec_add(flight, wind);
    printf("Довжина вітру {3, 4}: %.2f м/с\n", vec_length(wind));
    printf("Політ + вітер: {%.2f, %.2f}\n", ground.x, ground.y);
    Vec2 dir = vec_normalize(wind);
    printf("Напрямок вітру (одиничний): {%.2f, %.2f}, довжина %.2f\n", dir.x, dir.y,
           vec_length(dir));
    Vec2 wp1 = {100.0, 50.0};
    Vec2 wp2 = {160.0, 130.0};
    Vec2 d = vec_sub(wp2, wp1);
    printf("Від WP1 до WP2: {%.2f, %.2f}, відстань %.2f м\n", d.x, d.y, vec_length(d));
    Vec2 half = vec_add(wp1, vec_scale(d, 0.5));
    printf("Середина відрізка: {%.2f, %.2f}\n", half.x, half.y);

    printf("\n=== NED ===\n");
    Ned hover = {20.0, -5.0, -30.0};
    printf("north=%.2f east=%.2f down=%.2f -> висота %.2f м, на захід %.2f м\n", hover.north,
           hover.east, hover.down, -hover.down, -hover.east);

    printf("\n=== Градуси і радіани ===\n");
    printf("90 град = %.2f рад\n", deg_to_rad(90.0));
    printf("PI рад = %.2f град\n", rad_to_deg(PI));
    printf("cos(60) без перетворення = %.2f (це 60 РАДІАН!)\n", cos(60.0));
    printf("cos(60 град) = %.2f\n", cos(deg_to_rad(60.0)));

    printf("\n=== Широта і довгота ===\n");
    GeoPoint home = {50.450100, 30.523400};
    printf("Home: %.6f, %.6f\n", home.lat, home.lon);
    printf("1 град широти = %.1f м\n", METERS_PER_DEG_LAT);
    printf("1 град довготи на екваторі = %.1f м\n", meters_per_deg_lon(0.0));
    printf("1 град довготи на широті Home = %.1f м\n", meters_per_deg_lon(home.lat));

    GeoPoint target = offset_meters(home, 100.0, 200.0);
    printf("100 м на північ і 200 м на схід: %.6f, %.6f\n", target.lat, target.lon);
    Vec2 back = to_north_east(home, target);
    printf("Перевірка назад: north=%.2f м, east=%.2f м\n", back.x, back.y);

    /* Чому координати — у double: найменший крок float поблизу наших чисел */
    float lat_f = (float)home.lat;
    float lat_step = nextafterf(lat_f, 90.0f) - lat_f;
    printf("Крок float біля широти 50.45: %.7f град = %.2f м\n", lat_step,
           lat_step * METERS_PER_DEG_LAT);
    return 0;
}
