/* Урок 5. Підсумкове завдання: «Автономна місія в обхід заборонених зон».
 *
 * Що має зробити програма:
 *   1. Прочитати maps/final.txt, додати буфер.                           (готово)
 *   2. Визначити порядок облітання цілей A, B, C:                         (TODO 1)
 *      щоразу летимо до НАЙБЛИЖЧОЇ за BFS (не навпростець!) цілі.
 *   3. Злетіти.                                                           (готово)
 *   4. Перед кожним перельотом перевірити заряд: < MIN_BATTERY — додому.  (TODO 2)
 *   5. Знайти шлях до цілі; немає шляху — пропустити ціль.                (TODO 3)
 *   6. Пролетіти, надрукувати звіт: назва, висота, заряд.                 (TODO 4)
 *   7. Повернутися додому БЕЗПЕЧНИМ шляхом (не RTL!) і сісти.             (TODO 5)
 *   8. Звіт: скільки цілей облетіли + звіт вартового.                     (готово)
 *
 * Усі потрібні функції вже є: distances_from, find_path, keep_turns, path_length_m,
 * fly_route, land_and_wait. Дивись fly.c і уроки 2–4.
 *
 *   ./scripts/run.sh final_task
 */
#include <stdio.h>

#include "flight.h"
#include "grid.h"
#include "pathfinding.h"
#include "route.h"

#define ALTITUDE_M 30.0f
#define BUFFER_CELLS 1
#define MIN_BATTERY 35        /* % — нижче цього нову ціль не починаємо */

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

    /* Цілі, які ще треба облетіти: копія масиву цілей карти (вони вже в алфавітному порядку). */
    Target remaining[MAX_TARGETS];
    int remaining_count = grid.target_count;
    for (int i = 0; i < grid.target_count; i++) {
        remaining[i] = grid.targets[i];
    }

    /* ---- TODO 1: порядок облітання ----
     * Поки remaining_count > 0:
     *   - distances_from(&safe, from, dist)          (from спочатку = grid.start)
     *   - знайди в remaining ціль з найменшим dist[row][col] (-1 — недосяжна, пропускай)
     *   - жодна не досяжна -> надрукуй які і break
     *   - додай її в order, from = її клітинка, видали з remaining
     *     (видалити елемент i з масиву: remaining[i] = remaining[remaining_count - 1]; remaining_count--;
     *      порядок у remaining нам не важливий) */
    Target order[MAX_TARGETS];
    int order_count = 0;
    Cell from = grid.start;
    (void)from;
    (void)dist;
    /* <- заглушка: облітати в алфавітному порядку. Заміни своїм кодом. */
    for (int i = 0; i < remaining_count; i++) {
        order[order_count++] = remaining[i];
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

    Cell here = grid.start;   /* де дрон зараз (клітинка) */
    int visited = 0;
    for (int i = 0; i < order_count; i++) {
        Target target = order[i];
        /* ---- TODO 2: заряд ----
         * drone.battery_percent < MIN_BATTERY -> надрукуй і break
         * (-1 = автопілот ще не повідомив заряд; тоді не перериваємо) */

        /* ---- TODO 3: шлях ----
         * n = find_path(&safe, here, target.cell, path, MAX_PATH); 0 -> надрукуй і continue
         * turn_count = keep_turns(path, n, turns) */

        /* ---- TODO 4: політ і звіт ----
         * fly_route(...) повернув false -> return 1
         * here = target.cell; visited++;
         * надрукуй: "Ціль A: висота ... м, заряд ...%"  (drone.relative_alt_m, drone.battery_percent) */
        (void)target;
    }

    /* ---- TODO 5: додому ----
     * НЕ MODE_RTL — він летить навпростець через зони!
     * Шлях від here до grid.start через find_path, keep_turns, політ fly_route, потім land_and_wait. */
    (void)here;
    (void)path;
    (void)turns;
    land_and_wait(&drone);   /* <- заглушка: сідає там, де є. Заміни. */

    printf("\n===== ЗВІТ =====\nЦілей облетіли: %d з %d\n", visited, grid.target_count);
    guard_print_report(&guard);
    drone_close(&drone);
    return 0;
}
