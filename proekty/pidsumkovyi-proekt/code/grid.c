#include "grid.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

bool cell_equal(Cell a, Cell b)
{
    return a.row == b.row && a.col == b.col;
}

bool grid_in_bounds(const Grid *grid, Cell c)
{
    return c.row >= 0 && c.col >= 0 && c.row < grid->rows && c.col < grid->cols;
}

bool grid_is_free(const Grid *grid, Cell c)
{
    if (!grid_in_bounds(grid, c)) {
        return false;            /* спершу межі, і лише потім звертаємось до cells! */
    }
    char ch = grid->cells[c.row][c.col];
    return ch != ZONE && ch != BUFFER;
}

bool grid_find_target(const Grid *grid, char name, Cell *out)
{
    for (int i = 0; i < grid->target_count; i++) {
        if (grid->targets[i].name == name) {
            *out = grid->targets[i].cell;
            return true;
        }
    }
    return false;
}

/* Додати ціль так, щоб масив лишався відсортованим за літерою (A, B, C...). */
static void add_target(Grid *grid, char name, Cell cell)
{
    int i = grid->target_count;
    while (i > 0 && grid->targets[i - 1].name > name) {
        grid->targets[i] = grid->targets[i - 1];   /* зсуваємо більші літери праворуч */
        i--;
    }
    grid->targets[i].name = name;
    grid->targets[i].cell = cell;
    grid->target_count++;
}

/* Формат файлу:
 *   // коментар
 *   CELL 20          <- розмір клітинки в метрах (необов'язково, за замовчуванням 20)
 *   S....#....G      <- рядки карти, верхній рядок = північ
 */
bool load_grid(const char *path, Grid *grid, char *error, size_t error_size)
{
    FILE *file = fopen(path, "r");
    if (file == NULL) {
        snprintf(error, error_size, "не вдалося відкрити файл %s", path);
        return false;
    }

    memset(grid, 0, sizeof(*grid));
    grid->cell_m = 20.0;
    grid->start.row = -1;
    grid->start.col = -1;

    char line[512];                       /* з запасом: коментарі бувають довгими (кирилиця — 2 байти на літеру) */
    int line_number = 0;
    bool ok = true;
    while (ok && fgets(line, sizeof(line), file) != NULL) {
        line_number++;
        size_t len = strlen(line);
        if (len > 0 && line[len - 1] != '\n' && !feof(file)) {
            snprintf(error, error_size, "рядок %d: задовгий", line_number);
            ok = false;
            break;
        }
        /* Прибираємо кінець рядка: '\n', а у файлів з Windows ще й '\r' перед ним. */
        while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r')) {
            line[--len] = '\0';
        }
        if (len == 0 || strncmp(line, "//", 2) == 0) {
            continue;                              /* порожній рядок або коментар */
        }
        if (strncmp(line, "CELL ", 5) == 0) {
            grid->cell_m = strtod(line + 5, NULL);
            continue;
        }
        if (len > MAX_COLS) {
            snprintf(error, error_size, "рядок %d: задовгий (максимум %d символів)", line_number, MAX_COLS);
            ok = false;
            break;
        }
        if (grid->rows >= MAX_ROWS) {
            snprintf(error, error_size, "забагато рядків карти (максимум %d)", MAX_ROWS);
            ok = false;
            break;
        }
        if (grid->cols == 0) {
            grid->cols = (int)len;
        } else if ((int)len != grid->cols) {
            snprintf(error, error_size, "рядок %d: довжина %d, а має бути %d (усі рядки карти однакової довжини)",
                     line_number, (int)len, grid->cols);
            ok = false;
            break;
        }

        int row = grid->rows;
        for (int col = 0; col < grid->cols && ok; col++) {
            char ch = line[col];
            Cell here = {row, col};
            Cell existing;
            if (ch == START) {
                if (grid->start.row != -1) {
                    snprintf(error, error_size, "на карті дві літери S, а дім може бути лише один");
                    ok = false;
                }
                grid->start = here;
            } else if (isupper((unsigned char)ch)) {
                if (grid_find_target(grid, ch, &existing)) {
                    snprintf(error, error_size, "ціль %c зустрічається двічі", ch);
                    ok = false;
                } else {
                    add_target(grid, ch, here);
                }
            } else if (ch != FREE && ch != ZONE) {
                snprintf(error, error_size, "рядок %d: невідомий символ '%c'", line_number, ch);
                ok = false;
            }
        }
        memcpy(grid->cells[row], line, len + 1);   /* разом з '\0' */
        grid->rows++;
    }
    fclose(file);
    if (!ok) {
        return false;
    }

    if (grid->rows == 0) {
        snprintf(error, error_size, "карта порожня");
        return false;
    }
    if (grid->start.row == -1) {
        snprintf(error, error_size, "на карті немає S (точки старту)");
        return false;
    }
    if (grid->cell_m <= 0) {
        snprintf(error, error_size, "CELL має бути більше нуля");
        return false;
    }
    return true;
}

void print_grid(const Grid *grid, const Cell *path, int path_len)
{
    char picture[MAX_ROWS][MAX_COLS + 1];
    memcpy(picture, grid->cells, sizeof(picture));   /* малюємо на копії, карту не чіпаємо */
    for (int i = 0; i < path_len && path != NULL; i++) {
        char *ch = &picture[path[i].row][path[i].col];
        if (*ch == FREE || *ch == BUFFER) {          /* S і літери цілей не затираємо */
            *ch = '*';
        }
    }
    for (int r = 0; r < grid->rows; r++) {
        printf("  %s\n", picture[r]);
    }
}
