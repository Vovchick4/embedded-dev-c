/* Урок 1. Розв'язки вправ: швидкість алгоритму
 * Збірка: gcc -std=c11 -Wall -Wextra lesson01_exercises.c -o sol -lm && ./sol
 */

#include <stdbool.h>
#include <stdio.h>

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

/* Вправа 1 (★). Лінійний пошук, який рахує кроки.
 * Шукаємо value у data[0..n-1] зліва направо. Повертаємо, скільки елементів ми ПЕРЕГЛЯНУЛИ
 * (порівняли) до знаходження включно. Якщо не знайшли — переглянули всі: n. */
int search_steps(const int *data, int n, int value)
{
    for (int i = 0; i < n; i++) {
        if (data[i] == value) {
            return i + 1;
        }
    }
    return n;
}

/* Вправа 2 (★). Сума 1 + 2 + ... + n за O(1) — формулою, БЕЗ циклу.
 * Підказка: n * (n + 1) / 2. Для n <= 0 повертай 0. */
long long sum_to_n(long long n)
{
    if (n <= 0) {
        return 0;
    }
    return n * (n + 1) / 2;
}

/* Вправа 3 (★★). Скільки разів можна поділити n навпіл (цілочисельно), поки не стане 1.
 * Це і є log2(n), округлений вниз. halvings(1) = 0, halvings(8) = 3, halvings(9) = 3.
 * Для n <= 1 повертай 0. */
int halvings(long long n)
{
    int count = 0;
    while (n > 1) {
        n = n / 2;
        count++;
    }
    return count;
}

/* Вправа 4 (★★). Оцінка кількості операцій за типом складності.
 * kind: 'c' — O(1), 'g' — O(log n) (використай halvings), 'l' — O(n), 'q' — O(n²).
 * Для невідомого kind повертай -1. */
long long estimate_ops(char kind, long long n)
{
    switch (kind) {
    case 'c':
        return 1;
    case 'g':
        return halvings(n);
    case 'l':
        return n;
    case 'q':
        return n * n;
    default:
        return -1;
    }
}

/* Вправа 5 (★★). Чи встигне алгоритм у бюджет часу на мікроконтролері?
 * ops — кількість операцій, mhz — частота (168 для STM32F446, 1 операція = 1 такт),
 * budget_us — бюджет у мікросекундах. Час = ops / mhz мкс.
 * Повертай true, якщо час <= бюджету. */
bool fits_budget(long long ops, double mhz, double budget_us)
{
    double time_us = (double)ops / mhz;
    return time_us <= budget_us;
}

/* Вправа 6 (★★★). Чи є в лозі однакові номери повідомлень?
 * Перевір кожну пару (O(n²)) — так, повільно, зате просто.
 * Порожній масив (n = 0) і масив з одного елемента — дублікатів немає. */
bool has_duplicate(const int *ids, int n)
{
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (ids[i] == ids[j]) {
                return true;
            }
        }
    }
    return false;
}

int main(void)
{
    const int msg_log[] = {5, 8, 13, 21, 34};
    const int one[] = {1};
    check(search_steps(msg_log, 5, 5) == 1, "1: перший елемент за 1 крок");
    check(search_steps(msg_log, 5, 21) == 4, "1: четвертий елемент за 4 кроки");
    check(search_steps(msg_log, 5, 99) == 5, "1: не знайдено -> переглянули всі 5");
    check(search_steps(NULL, 0, 1) == 0 && search_steps(one, 1, 1) == 1,
          "1: порожній масив -> 0 кроків");

    check(sum_to_n(10) == 55, "2: сума до 10 = 55");
    check(sum_to_n(1000000) == 500000500000LL, "2: сума до мільйона (без переповнення)");
    check(sum_to_n(0) == 0 && sum_to_n(-5) == 0 && sum_to_n(1) == 1, "2: n <= 0 -> 0");

    check(halvings(1) == 0, "3: halvings(1) = 0");
    check(halvings(8) == 3, "3: halvings(8) = 3");
    check(halvings(9) == 3, "3: halvings(9) = 3");
    check(halvings(1000000) == 19, "3: halvings(1000000) = 19");

    check(estimate_ops('c', 1000) == 1, "4: O(1)");
    check(estimate_ops('g', 1024) == 10, "4: O(log n), n=1024");
    check(estimate_ops('l', 1000) == 1000, "4: O(n)");
    check(estimate_ops('q', 1000) == 1000000, "4: O(n^2)");
    check(estimate_ops('x', 1000) == -1, "4: невідомий тип -> -1");

    check(fits_budget(1000, 168.0, 2500.0), "5: 1000 операцій влазять у 2.5 мс");
    check(!fits_budget(1000000, 168.0, 2500.0) && fits_budget(0, 168.0, 1.0),
          "5: мільйон операцій НЕ влазить у 2.5 мс");
    check(fits_budget(420000, 168.0, 2500.0), "5: рівно 2500 мкс — ще влазить");

    const int d1[] = {7};
    const int d2[] = {3, 1, 4, 1, 5};
    const int d3[] = {9, 2, 6, 9};
    const int d4[] = {1, 2, 3, 4};
    check(!has_duplicate(NULL, 0), "6: порожній -> немає");
    check(!has_duplicate(d1, 1), "6: один елемент -> немає");
    check(has_duplicate(d2, 5), "6: є дублікат 1");
    check(has_duplicate(d3, 4), "6: дублікат на краях");
    check(!has_duplicate(d4, 4), "6: усі різні");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
