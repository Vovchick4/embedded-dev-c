/* geo.c — реалізація geo.h. */
#include "geo.h"

#include <math.h>

double geo_deg_to_rad(double deg)
{
    return deg * GEO_PI / 180.0;
}

double geo_rad_to_deg(double rad)
{
    return rad * 180.0 / GEO_PI;
}

double geo_distance_m(LatLon a, LatLon b)
{
    double lat1 = geo_deg_to_rad(a.lat_deg);
    double lat2 = geo_deg_to_rad(b.lat_deg);
    double dlat = lat2 - lat1;
    double dlon = geo_deg_to_rad(b.lon_deg - a.lon_deg);
    double h = sin(dlat / 2) * sin(dlat / 2) +
               cos(lat1) * cos(lat2) * sin(dlon / 2) * sin(dlon / 2);
    return 2.0 * GEO_EARTH_RADIUS_M * asin(sqrt(h));
}

LatLon geo_offset_m(LatLon origin, double north_m, double east_m)
{
    LatLon r;
    r.lat_deg = origin.lat_deg + geo_rad_to_deg(north_m / GEO_EARTH_RADIUS_M);
    r.lon_deg = origin.lon_deg +
                geo_rad_to_deg(east_m / (GEO_EARTH_RADIUS_M * cos(geo_deg_to_rad(origin.lat_deg))));
    return r;
}

PointM geo_to_local_m(LatLon origin, LatLon p)
{
    PointM r;
    r.north_m = geo_deg_to_rad(p.lat_deg - origin.lat_deg) * GEO_EARTH_RADIUS_M;
    r.east_m = geo_deg_to_rad(p.lon_deg - origin.lon_deg) * GEO_EARTH_RADIUS_M *
               cos(geo_deg_to_rad(origin.lat_deg));
    return r;
}

int32_t geo_deg_to_e7(double deg)
{
    return (int32_t)lround(deg * 1e7);   /* округлення, а не відкидання дробу */
}

double geo_e7_to_deg(int32_t e7)
{
    return e7 / 1e7;
}

bool geo_in_circle(PointM p, PointM center, double radius_m)
{
    double dn = p.north_m - center.north_m;
    double de = p.east_m - center.east_m;
    return dn * dn + de * de <= radius_m * radius_m;
}

bool geo_in_polygon(PointM p, const PointM *poly, size_t count)
{
    if (poly == NULL || count < 3) {
        return false;
    }
    bool inside = false;
    size_t j = count - 1;                 /* попередня вершина */
    for (size_t i = 0; i < count; i++) {
        const PointM *a = &poly[i];
        const PointM *b = &poly[j];
        /* Сторона a-b перетинає горизонталь точки? */
        if ((a->north_m > p.north_m) != (b->north_m > p.north_m)) {
            double east_at_cross = a->east_m + (p.north_m - a->north_m) *
                                   (b->east_m - a->east_m) / (b->north_m - a->north_m);
            if (p.east_m < east_at_cross) {
                inside = !inside;
            }
        }
        j = i;
    }
    return inside;
}
