/* Урок 6. Карта як граф, пошук шляху в обхід перешкод (BFS)
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <stdbool.h>
#include <stdio.h>
#include <string.h>

#define ROWS 6
#define COLS 10
#define MAX_CELLS (ROWS * COLS)

/* Клітинка карти. row росте ВНИЗ (на південь), col росте ВПРАВО (на схід).
 * Верхній рядок карти (row = 0) — це північ. */
typedef struct {
    int row;
    int col;
} Cell;

/* Чотири напрямки руху: північ, південь, захід, схід */
static const int DR[4] = {-1, 1, 0, 0};
static const int DC[4] = {0, 0, -1, 1};
static const char DIR_NAME[4] = {'N', 'S', 'W', 'E'};

/* Карта: ROWS рядків по COLS символів (+1 місце для '\0' у кінці кожного рядка) */
typedef char Map[ROWS][COLS + 1];

bool in_bounds(int row, int col)
{
    return row >= 0 && row < ROWS && col >= 0 && col < COLS;
}

bool is_free(Map map, int row, int col)
{
    return in_bounds(row, col) && map[row][col] != '#';
}

/* Таблиці результату BFS. static — щоб не лежали на стеку (на МК стек маленький). */
static int dist[ROWS][COLS];      /* кроків від старту; -1 = не досягнуто */
static Cell parent[ROWS][COLS];   /* з якої клітинки ми сюди прийшли */
static Cell queue[MAX_CELLS];     /* черга BFS: кожна клітинка потрапляє сюди не більше разу */

/* Пошук у ширину від start: хвиля розходиться на 1 клітинку за крок */
void bfs(Map map, Cell start)
{
    for (int r = 0; r < ROWS; r++) {
        for (int c = 0; c < COLS; c++) {
            dist[r][c] = -1;
            parent[r][c] = (Cell){-1, -1};
        }
    }
    int head = 0; /* звідки беремо */
    int tail = 0; /* куди кладемо */
    dist[start.row][start.col] = 0;
    queue[tail++] = start;

    while (head < tail) {
        Cell cur = queue[head++];
        for (int d = 0; d < 4; d++) {
            int nr = cur.row + DR[d];
            int nc = cur.col + DC[d];
            if (is_free(map, nr, nc) && dist[nr][nc] == -1) { /* вільна і ще не відвідана */
                dist[nr][nc] = dist[cur.row][cur.col] + 1;
                parent[nr][nc] = cur;
                queue[tail++] = (Cell){nr, nc};
            }
        }
    }
}

/* Відновлюємо шлях від goal до start по "батьках", потім розвертаємо.
 * Повертає кількість клітинок у path; 0 — ціль недосяжна. */
int restore_path(Cell start, Cell goal, Cell *path)
{
    if (dist[goal.row][goal.col] == -1) {
        return 0;
    }
    int n = 0;
    Cell cur = goal;
    while (!(cur.row == start.row && cur.col == start.col)) {
        path[n++] = cur;
        cur = parent[cur.row][cur.col];
    }
    path[n++] = start;
    /* зараз шлях записаний задом наперед: goal ... start — розвертаємо на місці */
    for (int i = 0; i < n / 2; i++) {
        Cell tmp = path[i];
        path[i] = path[n - 1 - i];
        path[n - 1 - i] = tmp;
    }
    return n;
}

/* Перетворює шлях на рядок напрямків N, S, W, E. out — місце на n символів. */
void directions(const Cell *path, int n, char *out)
{
    int len = 0;
    for (int i = 1; i < n; i++) {
        int dr = path[i].row - path[i - 1].row;
        int dc = path[i].col - path[i - 1].col;
        for (int d = 0; d < 4; d++) {
            if (DR[d] == dr && DC[d] == dc) {
                out[len++] = DIR_NAME[d];
            }
        }
    }
    out[len] = '\0';
}

void print_map(Map map)
{
    for (int r = 0; r < ROWS; r++) {
        printf("  %s\n", map[r]);
    }
}

int main(void)
{
    Map map = {
        "S...#.....",
        ".##.#.###.",
        "..#...#...",
        "..####.#..",
        "......#.#.",
        ".####....G",
    };
    Cell start = {0, 0};
    Cell goal = {5, 9};

    printf("Карта (верх = північ, # = заборонено):\n");
    print_map(map);

    bfs(map, start);

    printf("\nХвиля BFS (кроків від S):\n");
    for (int r = 0; r < ROWS; r++) {
        printf(" ");
        for (int c = 0; c < COLS; c++) {
            if (map[r][c] == '#') {
                printf("  #");
            } else {
                printf("%3d", dist[r][c]);
            }
        }
        printf("\n");
    }

    Cell path[MAX_CELLS];
    int n = restore_path(start, goal, path);
    printf("\nДовжина шляху: %d кроків, клітинок у шляху: %d\n", dist[goal.row][goal.col], n);
    printf("Перші клітинки (row,col):");
    for (int i = 0; i < n && i < 5; i++) {
        printf(" (%d,%d)", path[i].row, path[i].col);
    }
    printf(" ...\n");
    char dirs[MAX_CELLS + 1];
    directions(path, n, dirs);
    printf("Напрямки: %s\n", dirs);

    Map drawn;
    memcpy(drawn, map, sizeof(drawn)); /* копія карти: оригінал не чіпаємо */
    for (int i = 1; i + 1 < n; i++) {
        drawn[path[i].row][path[i].col] = '*';
    }
    printf("\nМаршрут:\n");
    print_map(drawn);

    Map closed;
    memcpy(closed, map, sizeof(closed));
    closed[4][9] = '#'; /* оточуємо ціль стінами */
    closed[5][8] = '#';
    bfs(closed, start);
    int n2 = restore_path(start, goal, path);
    printf("\nЗакрита ціль: dist = %d, клітинок у шляху: %d\n", dist[goal.row][goal.col], n2);
    printf("sizeof(Map) = %d байтів, dist = %d, parent = %d, queue = %d\n", (int)sizeof(Map),
           (int)sizeof(dist), (int)sizeof(parent), (int)sizeof(queue));
    return 0;
}
