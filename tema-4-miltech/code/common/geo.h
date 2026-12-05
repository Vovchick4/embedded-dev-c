/* geo.h — геометрія для навігації дрона (без MAVLink, лише <math.h>).
 *
 * Те, що ми вивели в темі 2 (уроки 8–9): відстань між GPS-точками (haversine),
 * зсув «на N метрів на північ / схід», перехід у локальні метри і назад,
 * перевірка «точка в колі / в полігоні». Використовують уроки 5, 6, 9 і проєкти.
 */
#ifndef GEO_H
#define GEO_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define GEO_PI 3.14159265358979323846
#define GEO_EARTH_RADIUS_M 6371000.0   /* середній радіус Землі */

/* Точка на карті: широта і довгота в градусах. */
typedef struct {
    double lat_deg;
    double lon_deg;
} LatLon;

/* Точка в локальній системі «від дому»: скільки метрів на північ і на схід. */
typedef struct {
    double north_m;
    double east_m;
} PointM;

double geo_deg_to_rad(double deg);
double geo_rad_to_deg(double rad);

/* Відстань між двома точками, м (формула гаверсинусів). */
double geo_distance_m(LatLon a, LatLon b);

/* Зсунути точку на north_m на північ і east_m на схід (наближення «плоскої Землі»). */
LatLon geo_offset_m(LatLon origin, double north_m, double east_m);

/* Де точка p відносно origin у метрах. */
PointM geo_to_local_m(LatLon origin, LatLon p);

/* MAVLink передає координати цілими числами: градуси * 10^7. */
int32_t geo_deg_to_e7(double deg);
double geo_e7_to_deg(int32_t e7);

/* Точка в колі (межа — «всередині»). */
bool geo_in_circle(PointM p, PointM center, double radius_m);

/* Точка в полігоні з count вершин (ray casting). Менше 3 вершин — false. */
bool geo_in_polygon(PointM p, const PointM *poly, size_t count);

#endif /* GEO_H */
