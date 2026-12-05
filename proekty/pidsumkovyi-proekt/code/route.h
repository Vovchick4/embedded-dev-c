/* Від клітинок до метрів і GPS (урок 3). */
#ifndef ROUTE_H
#define ROUTE_H

#include <stdbool.h>

#include "grid.h"

/* Залишити тільки точки повороту (+ перша і остання).
 * 31 клітинка шляху -> 5 точок маршруту для дрона.
 * out має вміщати n клітинок (у найгіршому випадку повороти — усюди). Повертає кількість точок. */
int keep_turns(const Cell *path, int n, Cell *out);

/* Зсув клітинки відносно S у метрах. Верх карти = північ, право = схід. */
typedef struct {
    double north_m;
    double east_m;
} Offset;

Offset cell_offset(const Grid *grid, Cell cell);

typedef struct {
    double lat;
    double lon;
} GeoPoint;

/* Точка, що на north_m північніше і east_m східніше від home. */
GeoPoint offset_to_geo(GeoPoint home, Offset offset);

/* Відстань між двома GPS-точками в метрах (для відстаней до кількох км — дуже точно). */
double distance_m(GeoPoint a, GeoPoint b);

/* У якій клітинці карти зараз дрон (найближча). Може бути поза картою! */
Cell geo_to_cell(const Grid *grid, GeoPoint home, GeoPoint point);

/* Довжина шляху в метрах (сума відрізків між сусідніми точками). */
double path_length_m(const Grid *grid, const Cell *points, int n);

/* Записати маршрут у файл формату «QGC WPL 110».
 * Його відкривають Mission Planner (Plan -> Load WP File) і QGroundControl (Plan -> Open),
 * щоб побачити маршрут на карті ДО польоту. */
bool write_waypoints_file(const char *path, const Grid *grid, GeoPoint home, float altitude_m,
                          const Cell *points, int n);

#endif /* ROUTE_H */
