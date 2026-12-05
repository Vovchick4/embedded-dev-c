/* Урок 4. Політ в обхід зон у симуляторі.
 * План: карта -> буфер -> BFS -> точки повороту -> зліт -> маршрут до G -> назад тим самим
 * шляхом -> посадка вдома. Вартовий увесь час перевіряє, чи дрон не в зоні.
 *
 * Запуск (SITL уже працює):
 *   ./scripts/run.sh fly
 *   ./scripts/run.sh fly maps/misto.txt
 */
#include <stdio.h>

#include "flight.h"
#include "grid.h"
#include "pathfinding.h"
#include "route.h"

#define ALTITUDE_M 30.0f
#define BUFFER_CELLS 1

static Grid grid;
static Grid safe;
static Cell path[MAX_PATH];
static Cell turns[MAX_PATH];
static Cell back[MAX_PATH];

int main(int argc, char **argv)
{
    const char *map_path = argc > 1 ? argv[1] : "maps/lesson.txt";

    /* ---- 1. Плануємо ДО зльоту. Немає шляху — навіть не злітаємо. ---- */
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
    add_buffer(&grid, BUFFER_CELLS, &safe);
    int path_len = find_path(&safe, grid.start, goal, path, MAX_PATH);
    if (path_len == 0) {
        printf("Шляху до G в обхід зон немає. Політ скасовано.\n");
        return 2;
    }
    int turn_count = keep_turns(path, path_len, turns);
    printf("Маршрут: %d точок, %g м\n", turn_count - 1, path_length_m(&grid, turns, turn_count));
    print_grid(&safe, path, path_len);

    /* ---- 2. Підключення до дрона ---- */
    Drone drone;
    printf("Підключаємось до автопілота (127.0.0.1:5762)...\n");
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
    printf("GPS готовий. Дім (клітинка S): %.6f, %.6f\n", home.lat, home.lon);

    /* Файл маршруту з СПРАВЖНІМ домом — щоб відкрити в Mission Planner / QGC. */
    write_waypoints_file("route.waypoints", &grid, home, ALTITUDE_M, turns + 1, turn_count - 1);

    FlightGuard guard = {&grid, &safe, home, 0, 0, 0};

    /* ---- 3. Політ ---- */
    if (!arm_and_takeoff(&drone, ALTITUDE_M)) {
        return 1;
    }

    printf("\n--- Летимо до G ---\n");
    if (!fly_route(&drone, &grid, home, ALTITUDE_M, turns, turn_count, &guard)) {
        return 1;
    }
    printf("Ціль G досягнута! Висимо 5 секунд...\n");
    drone_wait(&drone, 5.0);

    /* Додому — НЕ через RTL! RTL летить навпростець і перетне зони.
     * Летимо тим самим безпечним шляхом у зворотному порядку. */
    printf("\n--- Повертаємось додому тим самим шляхом ---\n");
    for (int i = 0; i < turn_count; i++) {
        back[i] = turns[turn_count - 1 - i];      /* перевернутий масив точок */
    }
    if (!fly_route(&drone, &grid, home, ALTITUDE_M, back, turn_count, &guard)) {
        return 1;
    }

    land_and_wait(&drone);
    guard_print_report(&guard);
    drone_close(&drone);
    return 0;
}
