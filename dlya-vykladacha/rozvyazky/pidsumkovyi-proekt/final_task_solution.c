/* РОЗВ'ЯЗОК підсумкового завдання — ДЛЯ ВИКЛАДАЧА.
 * Не викладай цей файл у публічний репозиторій до захисту проєктів.
 * Як запустити: скопіюй у proekty/pidsumkovyi-proekt/code/ і
 *   ./scripts/run.sh final_task_solution
 * (CMakeLists.txt сам додає ціль final_task_solution, якщо файл лежить поруч.)
 */
#include <stdio.h>

#include "flight.h"
#include "grid.h"
#include "pathfinding.h"
#include "route.h"

#define ALTITUDE_M 30.0f
#define BUFFER_CELLS 1
#define MIN_BATTERY 35

static Grid grid;
static Grid safe;
static int dist[MAX_ROWS][MAX_COLS];
static Cell path[MAX_PATH];
static Cell turns[MAX_PATH];

int main(int argc, char **argv)
{
    const char *map_path = argc > 1 ? argv[1] : "maps/final.txt";
    char error[160];
    if (!load_grid(map_path, &grid, error, sizeof(error))) {
        printf("Помилка в карті: %s\n", error);
        return 1;
    }
    add_buffer(&grid, BUFFER_CELLS, &safe);
    printf("Карта з буфером:\n");
    print_grid(&safe, NULL, 0);

    Target remaining[MAX_TARGETS];
    int remaining_count = grid.target_count;
    for (int i = 0; i < grid.target_count; i++) {
        remaining[i] = grid.targets[i];
    }

    /* ---- TODO 1: порядок облітання — щоразу найближча за BFS ціль ---- */
    Target order[MAX_TARGETS];
    int order_count = 0;
    Cell from = grid.start;
    while (remaining_count > 0) {
        distances_from(&safe, from, dist);
        int best = -1;
        int best_d = 0;
        for (int i = 0; i < remaining_count; i++) {
            int d = dist[remaining[i].cell.row][remaining[i].cell.col];
            if (d == -1) {
                continue;
            }
            if (best == -1 || d < best_d) {
                best = i;
                best_d = d;
            }
        }
        if (best == -1) {
            for (int i = 0; i < remaining_count; i++) {
                printf("Ціль %c недосяжна в обхід зон — пропускаємо\n", remaining[i].name);
            }
            break;
        }
        order[order_count++] = remaining[best];
        from = remaining[best].cell;
        /* Видалити елемент best: на його місце — останній. Порядок у remaining не важливий,
         * а при рівних відстанях вибір однаковий, бо ми порівнюємо строго «<». */
        remaining[best] = remaining[remaining_count - 1];
        remaining_count--;
    }
    if (order_count == 0) {
        printf("Жодна ціль недосяжна. Політ скасовано.\n");
        return 2;
    }
    printf("Порядок: ");
    for (int i = 0; i < order_count; i++) {
        printf("%c ", order[i].name);
    }
    printf("\n");

    Drone drone;
    if (!drone_connect(&drone, "127.0.0.1", 5762, 15.0)) {
        printf("Автопілот не знайдено. SITL запущений?\n");
        return 1;
    }
    printf("Чекаємо GPS...\n");
    if (!drone_wait_gps(&drone, 120.0)) {
        printf("GPS так і не з'явився\n");
        return 1;
    }
    GeoPoint home = drone.position;

    FlightGuard guard = {&grid, &safe, home, 0, 0, 0};

    if (!arm_and_takeoff(&drone, ALTITUDE_M)) {
        return 1;
    }

    Cell here = grid.start;
    int visited = 0;
    for (int i = 0; i < order_count; i++) {
        Target target = order[i];

        /* ---- TODO 2: перевірка заряду перед кожним перельотом ---- */
        if (drone.battery_percent >= 0 && drone.battery_percent < MIN_BATTERY) {
            printf("Заряд %d%% < %d%% — далі не летимо, повертаємось\n", drone.battery_percent, MIN_BATTERY);
            break;
        }

        /* ---- TODO 3: шлях до цілі ---- */
        int n = find_path(&safe, here, target.cell, path, MAX_PATH);
        if (n == 0) {
            printf("До %c шляху немає — пропускаємо\n", target.name);
            continue;
        }
        int turn_count = keep_turns(path, n, turns);
        printf("\n--- До цілі %c: %g м ---\n", target.name, path_length_m(&grid, turns, turn_count));

        /* ---- TODO 4: політ і звіт ---- */
        if (!fly_route(&drone, &grid, home, ALTITUDE_M, turns, turn_count, &guard)) {
            return 1;
        }
        here = target.cell;
        visited++;
        printf("Ціль %c: висота %.1f м, заряд %d%%\n", target.name, drone.relative_alt_m, drone.battery_percent);
    }

    /* ---- TODO 5: додому безпечним шляхом (НЕ RTL) і посадка ---- */
    printf("\n--- Додому ---\n");
    int n = find_path(&safe, here, grid.start, path, MAX_PATH);
    if (n == 0) {
        printf("Шляху додому немає?! Сідаємо тут.\n");
    } else {
        int turn_count = keep_turns(path, n, turns);
        if (!fly_route(&drone, &grid, home, ALTITUDE_M, turns, turn_count, &guard)) {
            return 1;
        }
    }
    land_and_wait(&drone);

    printf("\n===== ЗВІТ =====\nЦілей облетіли: %d з %d\n", visited, grid.target_count);
    guard_print_report(&guard);
    drone_close(&drone);
    return 0;
}
