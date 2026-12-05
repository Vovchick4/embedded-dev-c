/* Автоматичні перевірки планувальника. Запускай після КОЖНОЇ зміни в grid / pathfinding / route.
 *   ./scripts/run.sh tests
 * Усі рядки мають бути [OK]. Симулятор не потрібен.
 */
#include <math.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

#include "grid.h"
#include "pathfinding.h"
#include "route.h"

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

/* Зібрати Grid з рядків: записуємо тимчасовий файл і читаємо його load_grid. */
static void make_grid(Grid *grid, const char *const rows[], int n, double cell_m)
{
    const char *path = "test_map.tmp";
    FILE *file = fopen(path, "w");
    if (file == NULL) {
        printf("Не вдалося створити %s\n", path);
        exit(1);
    }
    fprintf(file, "CELL %g\n", cell_m);
    for (int i = 0; i < n; i++) {
        fprintf(file, "%s\n", rows[i]);
    }
    fclose(file);
    char error[160];
    if (!load_grid(path, grid, error, sizeof(error))) {
        printf("Тестова карта не читається: %s\n", error);
    }
    remove(path);
}

static bool path_is_valid(const Grid *grid, const Cell *path, int n)
{
    for (int i = 0; i < n; i++) {
        if (!grid_is_free(grid, path[i])) {
            return false;                       /* шлях проходить крізь зону */
        }
        if (i > 0) {
            int step = abs(path[i].row - path[i - 1].row) + abs(path[i].col - path[i - 1].col);
            if (step != 1) {
                return false;                   /* «стрибок» більше ніж на одну клітинку */
            }
        }
    }
    return true;
}

static Cell cell(int row, int col)
{
    Cell c = {row, col};
    return c;
}

static Grid g, closed, open, buffered, bad;
static Cell path[MAX_PATH];
static int dist[MAX_ROWS][MAX_COLS];

int main(void)
{
    /* --- Карта --- */
    const char *const rows_g[] = {
        "S...#....",
        ".##.#.##.",
        ".#..#..#.",
        ".#.##.##.",
        "........G",
    };
    make_grid(&g, rows_g, 5, 10.0);
    Cell goal = {-1, -1};
    check(g.rows == 5 && g.cols == 9, "карта 5 x 9");
    check(cell_equal(g.start, cell(0, 0)), "S знайдено в (0, 0)");
    check(grid_find_target(&g, 'G', &goal) && cell_equal(goal, cell(4, 8)), "G знайдено в (4, 8)");
    check(!grid_is_free(&g, cell(0, 4)), "'#' — не вільна");
    check(!grid_is_free(&g, cell(-1, 0)) && !grid_is_free(&g, cell(0, 9)), "за межами карти — не вільна");

    char error[160];
    check(!load_grid("немає_такого_файлу.txt", &bad, error, sizeof(error)), "неіснуючий файл -> помилка");

    /* --- BFS --- */
    int n = find_path(&g, g.start, goal, path, MAX_PATH);
    check(n == 13, "шлях S -> G: 12 кроків (13 клітинок)");
    check(n > 0 && cell_equal(path[0], g.start) && cell_equal(path[n - 1], goal),
          "шлях починається в S і закінчується в G");
    check(path_is_valid(&g, path, n), "шлях не заходить у зони і йде по сусідніх клітинках");
    check(find_path(&g, g.start, g.start, path, MAX_PATH) == 1, "шлях з S в S — одна клітинка");

    const char *const rows_closed[] = {
        "S....",
        "..###",
        "..#G#",
        "..###",
    };
    make_grid(&closed, rows_closed, 4, 10.0);
    Cell closed_goal = {-1, -1};
    grid_find_target(&closed, 'G', &closed_goal);
    check(find_path(&closed, closed.start, closed_goal, path, MAX_PATH) == 0, "ціль в оточенні -> шляху немає");

    distances_from(&g, g.start, dist);
    check(dist[4][8] == 12, "distances_from: до G 12 кроків");
    check(dist[0][4] == -1, "distances_from: зона = -1");

    /* --- Буфер --- */
    const char *const rows_open[] = {
        "S......",
        ".......",
        "...#...",
        ".......",
        "......G",
    };
    make_grid(&open, rows_open, 5, 10.0);
    add_buffer(&open, 1, &buffered);
    check(buffered.cells[1][2] == BUFFER && buffered.cells[3][4] == BUFFER, "буфер навколо зони, з діагоналями");
    check(buffered.cells[0][2] == FREE, "далі ніж 1 клітинка — не буфер");
    check(buffered.cells[2][3] == ZONE, "сама зона лишається '#'");
    Cell open_goal = {-1, -1};
    grid_find_target(&open, 'G', &open_goal);
    n = find_path(&buffered, open.start, open_goal, path, MAX_PATH);
    check(path_is_valid(&buffered, path, n) && n == 11, "шлях з буфером: 10 кроків, буфер обійдено");

    /* --- Точки повороту --- */
    const Cell line[] = {{0, 0}, {0, 1}, {0, 2}, {1, 2}, {2, 2}, {2, 3}};
    Cell turns[6];
    int turn_count = keep_turns(line, 6, turns);
    check(turn_count == 4, "keep_turns: старт, 2 повороти, фініш");
    check(turn_count == 4 && cell_equal(turns[1], cell(0, 2)) && cell_equal(turns[2], cell(2, 2)),
          "keep_turns: повороти в (0,2) і (2,2)");
    check(fabs(path_length_m(&g, line, 6) - path_length_m(&g, turns, turn_count)) < 1e-6,
          "довжина після keep_turns не змінилась");

    /* --- Метри і GPS --- */
    Offset o = cell_offset(&g, cell(0, 3));
    check(fabs(o.north_m) < 1e-6 && fabs(o.east_m - 30) < 1e-6, "3 клітинки на схід = 30 м схід");
    o = cell_offset(&g, cell(4, 0));
    check(fabs(o.north_m + 40) < 1e-6 && fabs(o.east_m) < 1e-6, "4 рядки вниз = 40 м на ПІВДЕНЬ (north = -40)");

    GeoPoint home = {50.4501, 30.5234};   /* Київ */
    Offset ne = {300, 400};
    GeoPoint p = offset_to_geo(home, ne);
    check(fabs(distance_m(home, p) - 500.0) < 1.0, "300 м північ + 400 м схід = 500 м");
    check(cell_equal(geo_to_cell(&g, home, offset_to_geo(home, cell_offset(&g, cell(4, 8)))), cell(4, 8)),
          "клітинка -> GPS -> клітинка повертає ту саму клітинку");

    if (g_failed == 0) {
        printf("\nУсе працює!\n");
    } else {
        printf("\nЄ помилки: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
