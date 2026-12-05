/* Урок 6. Розв'язки вправ: сітка, BFS, відновлення шляху
 * Збірка: gcc -std=c11 -Wall -Wextra lesson06_exercises.c -o sol -lm && ./sol
 */

#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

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

#define MAX_ROWS 8
#define MAX_COLS 16
#define MAX_CELLS (MAX_ROWS * MAX_COLS)

/* Клітинка: row росте на південь, col — на схід; row = 0 — північ. */
typedef struct {
    int row;
    int col;
} Cell;

/* Карта довільного розміру (до MAX_ROWS x MAX_COLS): розмір зберігаємо в полях. */
typedef struct {
    int rows;
    int cols;
    char cells[MAX_ROWS][MAX_COLS + 1]; /* cells[row][col], +1 — для '\0' */
} Grid;

/* Напрямки: північ, південь, захід, схід */
static const int DR[4] = {-1, 1, 0, 0};
static const int DC[4] = {0, 0, -1, 1};

/* Готова функція: заповнити Grid з масиву рядків (усі рядки однакової довжини). */
static void grid_load(Grid *g, const char *const *lines, int rows)
{
    memset(g, 0, sizeof(*g));
    g->rows = rows;
    g->cols = rows > 0 ? (int)strlen(lines[0]) : 0;
    for (int r = 0; r < rows; r++) {
        snprintf(g->cells[r], MAX_COLS + 1, "%s", lines[r]);
    }
}

static bool same_cell(Cell a, Cell b)
{
    return a.row == b.row && a.col == b.col;
}

/* Вправа 1 (★). Чи лежить клітинка (row, col) всередині карти?
 * Не забудь про від'ємні індекси і про порожню карту (rows == 0). */
bool in_bounds(const Grid *g, int row, int col)
{
    return row >= 0 && row < g->rows && col >= 0 && col < g->cols;
}

bool is_free(const Grid *g, int row, int col)
{
    return in_bounds(g, row, col) && g->cells[row][col] != '#';
}

/* Вправа 2 (★). Скільки вільних сусідів (N, S, W, E) у клітинки c?
 * Сусід за межами карти або '#' — не рахується. Використай DR, DC та is_free. */
int count_free_neighbors(const Grid *g, Cell c)
{
    int count = 0;
    for (int d = 0; d < 4; d++) {
        if (is_free(g, c.row + DR[d], c.col + DC[d])) {
            count++;
        }
    }
    return count;
}

/* Вправа 3 (★★). Довжина найкоротшого шляху (у кроках) від start до goal.
 * Якщо ціль недосяжна або start/goal стоять на '#' — повертай -1. Якщо start == goal — 0.
 * Напиши BFS сам: int dist[MAX_ROWS][MAX_COLS], заповнений -1, і черга Cell queue[MAX_CELLS]
 * з індексами head/tail. */
int bfs_distance(const Grid *g, Cell start, Cell goal)
{
    if (!is_free(g, start.row, start.col) || !is_free(g, goal.row, goal.col)) {
        return -1;
    }
    int dist[MAX_ROWS][MAX_COLS];
    for (int r = 0; r < MAX_ROWS; r++) {
        for (int c = 0; c < MAX_COLS; c++) {
            dist[r][c] = -1;
        }
    }
    Cell queue[MAX_CELLS];
    int head = 0;
    int tail = 0;
    dist[start.row][start.col] = 0;
    queue[tail++] = start;
    while (head < tail) {
        Cell cur = queue[head++];
        if (same_cell(cur, goal)) {
            return dist[cur.row][cur.col];
        }
        for (int d = 0; d < 4; d++) {
            int nr = cur.row + DR[d];
            int nc = cur.col + DC[d];
            if (is_free(g, nr, nc) && dist[nr][nc] == -1) {
                dist[nr][nc] = dist[cur.row][cur.col] + 1;
                queue[tail++] = (Cell){nr, nc};
            }
        }
    }
    return -1;
}

/* Готова функція (нічого не змінюй): BFS, що заповнює таблицю "батьків".
 * parent[r][c] — клітинка, з якої прийшли в (r, c). Для старту і недосяжних: {-1, -1}. */
static void bfs_parents(const Grid *g, Cell start, Cell parent[MAX_ROWS][MAX_COLS])
{
    bool visited[MAX_ROWS][MAX_COLS] = {{false}};
    Cell queue[MAX_CELLS];
    int head = 0;
    int tail = 0;
    for (int r = 0; r < MAX_ROWS; r++) {
        for (int c = 0; c < MAX_COLS; c++) {
            parent[r][c] = (Cell){-1, -1};
        }
    }
    visited[start.row][start.col] = true;
    queue[tail++] = start;
    while (head < tail) {
        Cell cur = queue[head++];
        for (int d = 0; d < 4; d++) {
            int nr = cur.row + DR[d];
            int nc = cur.col + DC[d];
            if (is_free(g, nr, nc) && !visited[nr][nc]) {
                visited[nr][nc] = true;
                parent[nr][nc] = cur;
                queue[tail++] = (Cell){nr, nc};
            }
        }
    }
}

/* Вправа 4 (★★). Віднови шлях від start до goal (включно з обома) за таблицею parent.
 * Іди від goal по parent до start, записуючи клітинки в path, потім розверни масив.
 * Повертай кількість клітинок. Якщо goal != start і parent[goal] == {-1, -1} — ціль
 * недосяжна, повертай 0. Якщо шлях не влазить у max_len клітинок — теж 0. */
int restore_path(Cell parent[MAX_ROWS][MAX_COLS], Cell start, Cell goal, Cell *path, int max_len)
{
    int n = 0;
    Cell cur = goal;
    while (!same_cell(cur, start)) {
        if (cur.row < 0 || n >= max_len) {
            return 0; /* недосяжно ({-1, -1}) або не влазить */
        }
        path[n++] = cur;
        cur = parent[cur.row][cur.col];
    }
    if (n >= max_len) {
        return 0;
    }
    path[n++] = start;
    for (int i = 0; i < n / 2; i++) {
        Cell tmp = path[i];
        path[i] = path[n - 1 - i];
        path[n - 1 - i] = tmp;
    }
    return n;
}

/* Вправа 5 (★). Намалюй шлях у копії карти out: спершу скопіюй карту (*out = *g —
 * структури в C копіюються присвоєнням), потім усі клітинки шляху, КРІМ першої
 * та останньої, заміни на '*'. Оригінальну карту не змінюй. */
void draw_path(const Grid *g, const Cell *path, int n, Grid *out)
{
    *out = *g;
    for (int i = 1; i + 1 < n; i++) {
        out->cells[path[i].row][path[i].col] = '*';
    }
}

/* Вправа 6 (★★★). Відстань (у кроках) до НАЙБЛИЖЧОЇ клітинки з символом target
 * (наприклад, 'C' — зарядна станція). Якщо жодна не досяжна — -1.
 * Підказка: звичайний BFS від start; щойно дістали з черги клітинку з target — це відповідь. */
int nearest_target(const Grid *g, Cell start, char target)
{
    if (!is_free(g, start.row, start.col)) {
        return -1;
    }
    int dist[MAX_ROWS][MAX_COLS];
    for (int r = 0; r < MAX_ROWS; r++) {
        for (int c = 0; c < MAX_COLS; c++) {
            dist[r][c] = -1;
        }
    }
    Cell queue[MAX_CELLS];
    int head = 0;
    int tail = 0;
    dist[start.row][start.col] = 0;
    queue[tail++] = start;
    while (head < tail) {
        Cell cur = queue[head++];
        if (g->cells[cur.row][cur.col] == target) {
            return dist[cur.row][cur.col];
        }
        for (int d = 0; d < 4; d++) {
            int nr = cur.row + DR[d];
            int nc = cur.col + DC[d];
            if (is_free(g, nr, nc) && dist[nr][nc] == -1) {
                dist[nr][nc] = dist[cur.row][cur.col] + 1;
                queue[tail++] = (Cell){nr, nc};
            }
        }
    }
    return -1;
}

int main(void)
{
    const char *map_lines[] = {
        "S..#....",
        ".#.#.##.",
        ".#...#..",
        ".####.#.",
        "......#G",
    };
    Grid map;
    grid_load(&map, map_lines, 5);
    Grid empty;
    grid_load(&empty, NULL, 0);

    check(in_bounds(&map, 0, 0) && in_bounds(&map, 4, 7), "1: кути всередині");
    check(!in_bounds(&map, -1, 0) && !in_bounds(&map, 0, -1), "1: від'ємні індекси — зовні");
    check(!in_bounds(&map, 5, 0) && !in_bounds(&map, 0, 8), "1: за правим і нижнім краєм — зовні");
    check(!in_bounds(&empty, 0, 0), "1: порожня карта");

    check(count_free_neighbors(&map, (Cell){0, 0}) == 2, "2: кут (0,0) — 2 вільні сусіди");
    check(count_free_neighbors(&map, (Cell){2, 7}) == 3, "2: (2,7) біля краю — 3 вільні сусіди");
    check(count_free_neighbors(&map, (Cell){4, 7}) == 1, "2: ціль у куті з перешкодою — 1");

    check(bfs_distance(&map, (Cell){0, 0}, (Cell){4, 7}) == 15, "3: S -> G = 15 кроків");
    check(bfs_distance(&map, (Cell){0, 0}, (Cell){0, 0}) == 0, "3: старт = ціль -> 0");
    check(bfs_distance(&map, (Cell){0, 0}, (Cell){0, 3}) == -1, "3: ціль на '#' -> -1");
    const char *walled_lines[] = {"S.#.", "..#G"};
    Grid walled;
    grid_load(&walled, walled_lines, 2);
    check(bfs_distance(&walled, (Cell){0, 0}, (Cell){1, 3}) == -1, "3: стіна — недосяжно");

    static Cell parent[MAX_ROWS][MAX_COLS];
    Cell path[MAX_CELLS];
    bfs_parents(&map, (Cell){0, 0}, parent);
    int n = restore_path(parent, (Cell){0, 0}, (Cell){4, 7}, path, MAX_CELLS);
    bool path_ok = n == 16 && same_cell(path[0], (Cell){0, 0}) && same_cell(path[15], (Cell){4, 7});
    for (int i = 1; path_ok && i < n; i++) {
        int step = abs(path[i].row - path[i - 1].row) + abs(path[i].col - path[i - 1].col);
        path_ok = step == 1 && map.cells[path[i].row][path[i].col] != '#';
    }
    check(path_ok, "4: шлях з 16 клітинок, від S до G, крок 1, без '#'");
    check(restore_path(parent, (Cell){0, 0}, (Cell){4, 7}, path, 10) == 0,
          "4: не влазить у max_len -> 0");
    check(restore_path(parent, (Cell){0, 0}, (Cell){0, 0}, path, MAX_CELLS) == 1 &&
              same_cell(path[0], (Cell){0, 0}),
          "4: start = goal -> одна клітинка");
    bfs_parents(&walled, (Cell){0, 0}, parent);
    check(restore_path(parent, (Cell){0, 0}, (Cell){1, 3}, path, MAX_CELLS) == 0,
          "4: недосяжна ціль -> 0");

    const char *small_lines[] = {"S..", "#.G"};
    Grid small;
    grid_load(&small, small_lines, 2);
    Grid drawn;
    memset(&drawn, 0, sizeof(drawn));
    const Cell p2[] = {{0, 0}, {0, 1}, {1, 1}, {1, 2}};
    draw_path(&small, p2, 4, &drawn);
    check(drawn.rows == 2 && strcmp(drawn.cells[0], "S*.") == 0 && strcmp(drawn.cells[1], "#*G") == 0,
          "5: '*' лише між стартом і ціллю");
    check(strcmp(small.cells[0], "S..") == 0 && strcmp(small.cells[1], "#.G") == 0,
          "5: оригінал не змінено");

    const char *charger_lines[] = {
        "S.#C",
        "..#.",
        "....",
        "C...",
    };
    Grid chargers;
    grid_load(&chargers, charger_lines, 4);
    check(nearest_target(&chargers, (Cell){0, 0}, 'C') == 3,
          "6: найближча станція за 3 кроки (зліва знизу)");
    check(nearest_target(&chargers, (Cell){0, 3}, 'C') == 0, "6: стоїмо на станції -> 0");
    check(nearest_target(&walled, (Cell){0, 0}, 'G') == -1, "6: станція за стіною -> -1");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
