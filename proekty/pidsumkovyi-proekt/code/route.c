#include "route.h"

#include <math.h>
#include <stdio.h>

#define PI 3.14159265358979323846
#define METERS_PER_DEGREE 111320.0   /* скільки метрів в 1 градусі широти */

int keep_turns(const Cell *path, int n, Cell *out)
{
    if (n <= 2) {
        for (int i = 0; i < n; i++) {
            out[i] = path[i];
        }
        return n;
    }
    int count = 0;
    out[count++] = path[0];
    for (int i = 1; i + 1 < n; i++) {
        /* Напрямок «звідки прийшли» і «куди йдемо далі». */
        int in_r = path[i].row - path[i - 1].row;
        int in_c = path[i].col - path[i - 1].col;
        int out_r = path[i + 1].row - path[i].row;
        int out_c = path[i + 1].col - path[i].col;
        if (in_r != out_r || in_c != out_c) {
            out[count++] = path[i];          /* напрямок змінився — це поворот */
        }
    }
    out[count++] = path[n - 1];
    return count;
}

Offset cell_offset(const Grid *grid, Cell cell)
{
    /* Рядки рахуються ВНИЗ (на південь), тому північ = S.row - row. */
    Offset o;
    o.north_m = (grid->start.row - cell.row) * grid->cell_m;
    o.east_m = (cell.col - grid->start.col) * grid->cell_m;
    return o;
}

GeoPoint offset_to_geo(GeoPoint home, Offset offset)
{
    GeoPoint p;
    p.lat = home.lat + offset.north_m / METERS_PER_DEGREE;
    /* Градус довготи коротшає ближче до полюсів, тому ділимо ще на cos(широти). */
    p.lon = home.lon + offset.east_m / (METERS_PER_DEGREE * cos(home.lat * PI / 180.0));
    return p;
}

double distance_m(GeoPoint a, GeoPoint b)
{
    double north = (b.lat - a.lat) * METERS_PER_DEGREE;
    double east = (b.lon - a.lon) * METERS_PER_DEGREE * cos(a.lat * PI / 180.0);
    return sqrt(north * north + east * east);
}

Cell geo_to_cell(const Grid *grid, GeoPoint home, GeoPoint point)
{
    double north = (point.lat - home.lat) * METERS_PER_DEGREE;
    double east = (point.lon - home.lon) * METERS_PER_DEGREE * cos(home.lat * PI / 180.0);
    Cell c;
    c.row = grid->start.row - (int)lround(north / grid->cell_m);
    c.col = grid->start.col + (int)lround(east / grid->cell_m);
    return c;
}

double path_length_m(const Grid *grid, const Cell *points, int n)
{
    double total = 0.0;
    for (int i = 1; i < n; i++) {
        Offset a = cell_offset(grid, points[i - 1]);
        Offset b = cell_offset(grid, points[i]);
        total += hypot(b.north_m - a.north_m, b.east_m - a.east_m);
    }
    return total;
}

bool write_waypoints_file(const char *path, const Grid *grid, GeoPoint home, float altitude_m,
                          const Cell *points, int n)
{
    FILE *file = fopen(path, "w");
    if (file == NULL) {
        return false;
    }
    /* Колонки: номер, поточна, система координат, команда, 4 параметри, lat, lon, висота, автопродовження.
     * Рядок 0 — дім. Далі точки: команда 16 = NAV_WAYPOINT, система 3 = висота над домом. */
    fprintf(file, "QGC WPL 110\n");
    fprintf(file, "0\t1\t0\t16\t0\t0\t0\t0\t%.7f\t%.7f\t0\t1\n", home.lat, home.lon);
    for (int i = 0; i < n; i++) {
        GeoPoint p = offset_to_geo(home, cell_offset(grid, points[i]));
        fprintf(file, "%d\t0\t3\t16\t0\t0\t0\t0\t%.7f\t%.7f\t%.1f\t1\n", i + 1, p.lat, p.lon, altitude_m);
    }
    /* fclose повертає не 0, якщо щось не дописалось (наприклад, закінчилось місце на диску). */
    return fclose(file) == 0;
}
