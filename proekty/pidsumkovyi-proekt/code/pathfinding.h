/* Пошук шляху на карті (урок 2) і буферна зона (урок 3). */
#ifndef PATHFINDING_H
#define PATHFINDING_H

#include "grid.h"

/* Найкоротший шлях від from до to в обхід зон (BFS, 4 сусіди).
 * Записує клітинки по порядку, включно з from і to, у масив path (місця на max_len клітинок).
 * Повертає кількість клітинок. 0 — шляху немає (або не влазить у max_len). */
int find_path(const Grid *grid, Cell from, Cell to, Cell *path, int max_len);

/* Скільки кроків від from до кожної клітинки (-1 = недосяжна). Те саме BFS, але без шляху.
 * Результат — у масив dist, який дає той, хто викликає. */
void distances_from(const Grid *grid, Cell from, int dist[MAX_ROWS][MAX_COLS]);

/* Нова карта result, де навколо кожної зони '#' додано margin клітинок буфера '+'.
 * Дім і цілі буфером не затираються. */
void add_buffer(const Grid *grid, int margin, Grid *result);

#endif /* PATHFINDING_H */
