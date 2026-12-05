/* Карта-сітка: читання з файлу, друк, перевірки клітинок (урок 1). */
#ifndef GRID_H
#define GRID_H

#include <stdbool.h>
#include <stddef.h>

/* Найбільша карта, яку вміє читати програма. Пам'ять — фіксована, без malloc. */
#define MAX_ROWS 64
#define MAX_COLS 64
#define MAX_TARGETS 26                    /* цілі — великі латинські літери A..Z */
#define MAX_PATH (MAX_ROWS * MAX_COLS)    /* довший шлях неможливий: кожна клітинка один раз */

typedef struct {
    int row;
    int col;
} Cell;

/* Символи на карті */
enum {
    FREE = '.',      /* можна літати */
    ZONE = '#',      /* заборонена зона */
    BUFFER = '+',    /* «запас» навколо зони (додає програма, урок 3) */
    START = 'S'      /* старт = дім (точка зльоту) */
};

/* Ціль на карті: літера і клітинка. */
typedef struct {
    char name;
    Cell cell;
} Target;

typedef struct {
    int rows;
    int cols;
    double cell_m;                        /* розмір однієї клітинки в метрах */
    char cells[MAX_ROWS][MAX_COLS + 1];   /* cells[рядок][стовпець]; +1 — місце для '\0' */
    Cell start;
    Target targets[MAX_TARGETS];          /* цілі в алфавітному порядку: 'G' або 'A', 'B', 'C'... */
    int target_count;
} Grid;

bool cell_equal(Cell a, Cell b);

/* Чи клітинка взагалі на карті. */
bool grid_in_bounds(const Grid *grid, Cell c);

/* Чи можна туди літати: на карті і не зона / не буфер. */
bool grid_is_free(const Grid *grid, Cell c);

/* Знайти ціль за літерою. true — знайдено, клітинка в *out. */
bool grid_find_target(const Grid *grid, char name, Cell *out);

/* Прочитати карту з текстового файлу. Якщо щось не так — повертає false
 * і пише зрозумілу причину в error (буфер розміром error_size). */
bool load_grid(const char *path, Grid *grid, char *error, size_t error_size);

/* Надрукувати карту. Клітинки шляху (якщо path != NULL) малюються як '*'. */
void print_grid(const Grid *grid, const Cell *path, int path_len);

#endif /* GRID_H */
