#include "pathfinding.h"

#include <string.h>

/* Зсуви до 4 сусідів: північ, південь, захід, схід. */
static const int DR[4] = {-1, 1, 0, 0};
static const int DC[4] = {0, 0, -1, 1};

/* Черга на масиві (тема 2, урок 4). Кожна клітинка потрапляє в чергу не більше
 * одного разу, тому MAX_PATH місць вистачить завжди — переповнення не буває.
 * static: 16 КБ — не на стеку функції. */
static Cell queue[MAX_PATH];

void distances_from(const Grid *grid, Cell from, int dist[MAX_ROWS][MAX_COLS])
{
    for (int r = 0; r < MAX_ROWS; r++) {
        for (int c = 0; c < MAX_COLS; c++) {
            dist[r][c] = -1;
        }
    }
    if (!grid_is_free(grid, from)) {
        return;
    }
    int head = 0;                 /* звідки беремо */
    int tail = 0;                 /* куди кладемо */
    queue[tail++] = from;
    dist[from.row][from.col] = 0;
    while (head < tail) {
        Cell cur = queue[head++];
        for (int k = 0; k < 4; k++) {
            Cell next = {cur.row + DR[k], cur.col + DC[k]};
            if (grid_is_free(grid, next) && dist[next.row][next.col] == -1) {
                dist[next.row][next.col] = dist[cur.row][cur.col] + 1;
                queue[tail++] = next;
            }
        }
    }
}

int find_path(const Grid *grid, Cell from, Cell to, Cell *path, int max_len)
{
    if (!grid_is_free(grid, from) || !grid_is_free(grid, to)) {
        return 0;
    }

    /* Той самий BFS, що в темі 2, урок 6: dist + parent. */
    static int dist[MAX_ROWS][MAX_COLS];
    static Cell parent[MAX_ROWS][MAX_COLS];
    for (int r = 0; r < grid->rows; r++) {
        for (int c = 0; c < grid->cols; c++) {
            dist[r][c] = -1;
        }
    }

    int head = 0;
    int tail = 0;
    queue[tail++] = from;
    dist[from.row][from.col] = 0;

    while (head < tail) {
        Cell cur = queue[head++];
        if (cell_equal(cur, to)) {
            break;                                   /* ціль знайдено — далі шукати не треба */
        }
        for (int k = 0; k < 4; k++) {
            Cell next = {cur.row + DR[k], cur.col + DC[k]};
            if (grid_is_free(grid, next) && dist[next.row][next.col] == -1) {
                dist[next.row][next.col] = dist[cur.row][cur.col] + 1;
                parent[next.row][next.col] = cur;
                queue[tail++] = next;
            }
        }
    }

    if (dist[to.row][to.col] == -1) {
        return 0;                                    /* хвиля не дійшла до цілі */
    }
    int count = dist[to.row][to.col] + 1;            /* кроків + 1 = клітинок */
    if (count > max_len) {
        return 0;                                    /* не влазить у масив того, хто викликав */
    }

    /* Ідемо від цілі назад по parent і заповнюємо масив З КІНЦЯ —
     * тоді розвертати нічого не треба: path[0] = from, path[count-1] = to. */
    Cell c = to;
    for (int i = count - 1; i >= 0; i--) {
        path[i] = c;
        c = parent[c.row][c.col];
    }
    return count;
}

void add_buffer(const Grid *grid, int margin, Grid *result)
{
    *result = *grid;                     /* копія всієї структури одним присвоєнням */
    for (int r = 0; r < grid->rows; r++) {
        for (int c = 0; c < grid->cols; c++) {
            if (grid->cells[r][c] != ZONE) {
                continue;
            }
            /* Квадрат (2*margin+1) x (2*margin+1) навколо зони — теж не літаємо. */
            for (int dr = -margin; dr <= margin; dr++) {
                for (int dc = -margin; dc <= margin; dc++) {
                    Cell n = {r + dr, c + dc};
                    if (grid_in_bounds(grid, n) && result->cells[n.row][n.col] == FREE) {
                        result->cells[n.row][n.col] = BUFFER;
                    }
                }
            }
        }
    }
}
