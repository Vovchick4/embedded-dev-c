/* Урок 9. Відстань між точками, швидкість, траєкторія
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <math.h>
#include <stdio.h>

#define PI 3.14159265358979323846
#define EARTH_RADIUS_M 6371000.0 /* середній радіус Землі */
#define METERS_PER_DEG_LAT 111320.0

typedef struct {
    double lat;
    double lon;
} GeoPoint;

/* Точка треку: координати + час від початку польоту */
typedef struct {
    GeoPoint pos;
    double time_s;
} TrackPoint;

double deg_to_rad(double deg)
{
    return deg * PI / 180.0;
}

double rad_to_deg(double rad)
{
    return rad * 180.0 / PI;
}

/* Пласке наближення: метри на північ і схід, далі Піфагор. Для відстаней до кількох км. */
double distance_flat(GeoPoint a, GeoPoint b)
{
    double north = (b.lat - a.lat) * METERS_PER_DEG_LAT;
    double east = (b.lon - a.lon) * METERS_PER_DEG_LAT * cos(deg_to_rad(a.lat));
    return sqrt(north * north + east * east);
}

/* Формула гаверсинуса: відстань по поверхні кулі */
double haversine(GeoPoint a, GeoPoint b)
{
    double lat1 = deg_to_rad(a.lat);
    double lat2 = deg_to_rad(b.lat);
    double d_lat = lat2 - lat1;
    double d_lon = deg_to_rad(b.lon - a.lon);
    double h = sin(d_lat / 2) * sin(d_lat / 2) +
               cos(lat1) * cos(lat2) * sin(d_lon / 2) * sin(d_lon / 2);
    double c = 2 * atan2(sqrt(h), sqrt(1 - h));
    return EARTH_RADIUS_M * c;
}

/* Курс (азимут) з a на b: 0 = північ, 90 = схід, 180 = південь, 270 = захід */
double bearing(GeoPoint a, GeoPoint b)
{
    double lat1 = deg_to_rad(a.lat);
    double lat2 = deg_to_rad(b.lat);
    double d_lon = deg_to_rad(b.lon - a.lon);
    double y = sin(d_lon) * cos(lat2);
    double x = cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(d_lon);
    double deg = rad_to_deg(atan2(y, x));
    return fmod(deg + 360.0, 360.0); /* з -180..180 у 0..360 */
}

/* Довжина траєкторії = сума відстаней між сусідніми точками */
double track_length(const TrackPoint *track, int n)
{
    double total = 0.0;
    for (int i = 1; i < n; i++) {
        total += haversine(track[i - 1].pos, track[i].pos);
    }
    return total;
}

int main(void)
{
    GeoPoint home = {50.450100, 30.523400};
    GeoPoint wp = {50.454600, 30.529800};
    GeoPoint lviv = {49.839700, 24.029700};

    printf("=== Відстань ===\n");
    printf("Home -> WP:   пласка %.1f м, гаверсинус %.1f м\n", distance_flat(home, wp),
           haversine(home, wp));
    printf("Home -> Львів: пласка %.1f км, гаверсинус %.1f км\n", distance_flat(home, lviv) / 1000,
           haversine(home, lviv) / 1000);

    printf("\n=== Курс ===\n");
    printf("Home -> WP: %.1f град\n", bearing(home, wp));
    printf("WP -> Home: %.1f град\n", bearing(wp, home));
    printf("Home -> Львів: %.1f град\n", bearing(home, lviv));
    printf("Рівно на північ: %.1f град\n", bearing(home, (GeoPoint){50.46, 30.5234}));

    printf("\n=== Трек польоту ===\n");
    const TrackPoint track[] = {
        {{50.450100, 30.523400}, 0.0},  {{50.450900, 30.523400}, 10.0},
        {{50.451700, 30.524200}, 20.0}, {{50.452500, 30.525600}, 30.0},
        {{50.453100, 30.527400}, 40.0},
    };
    const int n = (int)(sizeof(track) / sizeof(track[0]));
    for (int i = 1; i < n; i++) {
        double d = haversine(track[i - 1].pos, track[i].pos);
        double dt = track[i].time_s - track[i - 1].time_s;
        printf("  відрізок %d: %.1f м за %.1f с -> %.1f м/с, курс %.1f град\n", i, d, dt, d / dt,
               bearing(track[i - 1].pos, track[i].pos));
    }
    double length = track_length(track, n);
    double duration = track[n - 1].time_s - track[0].time_s;
    double avg_speed = length / duration;
    printf("Довжина треку: %.1f м за %.1f с\n", length, duration);
    printf("Середня швидкість: %.1f м/с = %.1f км/год\n", avg_speed, avg_speed * 3.6);
    printf("Від старту по прямій: %.1f м\n", haversine(track[0].pos, track[n - 1].pos));

    printf("\n=== Час прибуття ===\n");
    GeoPoint now = track[n - 1].pos;
    double to_wp = haversine(now, wp);
    double eta = to_wp / avg_speed;
    printf("До WP: %.1f м, курс %.1f град, ETA %.1f с при %.1f м/с\n", to_wp, bearing(now, wp), eta,
           avg_speed);
    return 0;
}
