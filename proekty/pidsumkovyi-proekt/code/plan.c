/* Уроки 1–3. Планувальник маршруту — БЕЗ симулятора.
 * Читає карту, шукає шлях від S до G в обхід зон, друкує його і записує файл маршруту
 * для Mission Planner / QGroundControl.
 *
 * Запуск:
 *   ./scripts/run.sh plan                          карта maps/lesson.txt, буфер 1 клітинка
 *   ./scripts/run.sh plan maps/misto.txt           інша карта
 *   ./scripts/run.sh plan maps/misto.txt 0         без буфера
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#include "grid.h"
#include "pathfinding.h"
#include "route.h"

/* «Дім» симулятора за замовчуванням у scripts/run_sitl.sh (Київ).
 * Якщо запускаєш SITL з іншим HOME_LOC — постав сюди ті самі координати. */
static const GeoPoint SITL_HOME = {50.4501, 30.5234};
#define ALTITUDE_M 30.0f

/* Великі масиви — static: так вони не займають стек функції main. */
static Grid grid;
static Grid safe;
static Cell path[MAX_PATH];
static Cell turns[MAX_PATH];

int main(int argc, char **argv)
{
    const char *map_path = argc > 1 ? argv[1] : "maps/lesson.txt";
    int margin = argc > 2 ? atoi(argv[2]) : 1;

    /* ---- Урок 1: карта ---- */
    char error[160];
    if (!load_grid(map_path, &grid, error, sizeof(error))) {
        printf("Помилка в карті: %s\n", error);
        return 1;
    }
    Cell goal;
    if (!grid_find_target(&grid, 'G', &goal)) {
        printf("На карті немає цілі G\n");
        return 1;
    }
    printf("Карта %s: %d x %d клітинок, 1 клітинка = %g м (%g x %g м)\n", map_path, grid.rows, grid.cols,
           grid.cell_m, grid.cols * grid.cell_m, grid.rows * grid.cell_m);
    print_grid(&grid, NULL, 0);

    Offset straight = cell_offset(&grid, goal);
    printf("\nЦіль G: %g м на північ, %g м на схід від дому\n", straight.north_m, straight.east_m);

    /* ---- Урок 3: буфер навколо зон ---- */
    add_buffer(&grid, margin, &safe);
    if (margin > 0) {
        printf("\nКарта з буфером %d клітинка(и) навколо зон ('+'):\n", margin);
        print_grid(&safe, NULL, 0);
    }

    /* ---- Урок 2: пошук шляху ---- */
    int path_len = find_path(&safe, grid.start, goal, path, MAX_PATH);
    if (path_len == 0) {
        printf("\nДо цілі не долетіти: шляху в обхід зон немає. Політ скасовано.\n");
        return 2;
    }
    printf("\nНайкоротший шлях: %d кроків\n", path_len - 1);
    print_grid(&safe, path, path_len);

    /* ---- Урок 3: точки повороту і метри ---- */
    int turn_count = keep_turns(path, path_len, turns);
    printf("\nТочки маршруту для дрона (тільки повороти): %d\n", turn_count);
    for (int i = 0; i < turn_count; i++) {
        Offset o = cell_offset(&grid, turns[i]);
        printf("  %d: клітинка (%d, %d)  ->  %g м північ, %g м схід\n", i, turns[i].row, turns[i].col, o.north_m,
               o.east_m);
    }
    double straight_m = sqrt(straight.north_m * straight.north_m + straight.east_m * straight.east_m);
    printf("Довжина маршруту: %g м (навпростець було б %g м, але там зона)\n",
           path_length_m(&grid, turns, turn_count), straight_m);

    /* У файл — без першої точки: це сам дім, він і так записаний як рядок 0.
     * turns + 1 — вказівник на другий елемент масиву, turn_count - 1 — скільки їх далі. */
    if (write_waypoints_file("route.waypoints", &grid, SITL_HOME, ALTITUDE_M, turns + 1, turn_count - 1)) {
        printf("\nМаршрут записано в route.waypoints — відкрий у Mission Planner або QGroundControl\n");
    }
    return 0;
}
