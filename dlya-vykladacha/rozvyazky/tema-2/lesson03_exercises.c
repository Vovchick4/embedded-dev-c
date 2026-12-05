/* Урок 3. Розв'язки вправ: сортування та бінарний пошук
 * Збірка: gcc -std=c11 -Wall -Wextra lesson03_exercises.c -o sol -lm && ./sol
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

/* Чи збігаються два масиви int довжини n */
static bool same(const int *a, const int *b, int n)
{
    return memcmp(a, b, (size_t)n * sizeof(int)) == 0;
}

/* Вправа 1 (★). Відсортуй v за зростанням БУЛЬБАШКОЮ (без qsort).
 * Поверни кількість обмінів, які знадобились. */
int bubble_sort(int *v, int n)
{
    int swaps = 0;
    for (int pass = 0; pass < n - 1; pass++) {
        for (int i = 0; i < n - 1 - pass; i++) {
            if (v[i] > v[i + 1]) {
                int tmp = v[i];
                v[i] = v[i + 1];
                v[i + 1] = tmp;
                swaps++;
            }
        }
    }
    return swaps;
}

/* Вправа 2 (★★). Відсортуй v за зростанням ВСТАВКАМИ (без qsort). */
void insertion_sort(int *v, int n)
{
    for (int i = 1; i < n; i++) {
        int current = v[i];
        int j = i;
        while (j > 0 && v[j - 1] > current) {
            v[j] = v[j - 1];
            j--;
        }
        v[j] = current;
    }
}

/* Вправа 3 (★★). Бінарний пошук: індекс target у ВІДСОРТОВАНОМУ v або -1.
 * Не використовуй bsearch — напиши цикл з left/right/mid. */
int binary_search(const int *v, int n, int target)
{
    int left = 0;
    int right = n - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (v[mid] == target) {
            return mid;
        }
        if (v[mid] < target) {
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }
    return -1;
}

/* Вправа 4 (★★). Дві «межі» у ВІДСОРТОВАНОМУ v (обидві — бінарним пошуком, O(log n)):
 * lower_bound — перший індекс, де v[i] >= x;
 * upper_bound — перший індекс, де v[i] > x.
 * Якщо такого елемента немає — повертай n. Підказка: шукай у напіввідкритому [left, right),
 * де спочатку right = n. */
int lower_bound(const int *v, int n, int x)
{
    int left = 0;
    int right = n;
    while (left < right) {
        int mid = left + (right - left) / 2;
        if (v[mid] < x) {
            left = mid + 1;
        } else {
            right = mid;
        }
    }
    return left;
}

int upper_bound(const int *v, int n, int x)
{
    int left = 0;
    int right = n;
    while (left < right) {
        int mid = left + (right - left) / 2;
        if (v[mid] <= x) {
            left = mid + 1;
        } else {
            right = mid;
        }
    }
    return left;
}

/* Вправа 5 (★★). Скільки міток часу у ВІДСОРТОВАНОМУ times потрапляє в [from, to]?
 * Використай свої lower_bound(from) і upper_bound(to): різниця індексів = кількість.
 * Для from > to повертай 0. */
int count_in_window(const int *times, int n, int from, int to)
{
    if (from > to) {
        return 0;
    }
    return upper_bound(times, n, to) - lower_bound(times, n, from);
}

/* Вправа 6 (★★★). Відсортуй дрони для зльоту: спершу з БІЛЬШИМ зарядом,
 * а за однакового заряду — з меншим id. Напиши функцію порівняння cmp_takeoff
 * і виклич qsort у sort_for_takeoff. */
typedef struct {
    int id;
    int battery; /* % */
} Drone;

int cmp_takeoff(const void *pa, const void *pb)
{
    const Drone *a = (const Drone *)pa;
    const Drone *b = (const Drone *)pb;
    if (a->battery != b->battery) {
        return (a->battery < b->battery) - (a->battery > b->battery); /* спадання */
    }
    return (a->id > b->id) - (a->id < b->id); /* зростання */
}

void sort_for_takeoff(Drone *drones, int n)
{
    if (n > 0) {
        qsort(drones, (size_t)n, sizeof(drones[0]), cmp_takeoff);
    }
}

int main(void)
{
    int a[] = {5, 1, 4, 2, 8};
    const int a_ok[] = {1, 2, 4, 5, 8};
    int swaps = bubble_sort(a, 5);
    check(same(a, a_ok, 5), "1: бульбашка сортує");
    check(swaps == 4, "1: рівно 4 обміни для {5,1,4,2,8}");
    int sorted[] = {1, 2, 3};
    check(bubble_sort(sorted, 3) == 0, "1: відсортований -> 0 обмінів");
    check(bubble_sort(NULL, 0) == 0, "1: порожній масив не ламається");

    int b[] = {9, -3, 7, 7, 0, 12, -3};
    const int b_ok[] = {-3, -3, 0, 7, 7, 9, 12};
    insertion_sort(b, 7);
    check(same(b, b_ok, 7), "2: вставки з повторами і від'ємними");
    int one[] = {42};
    insertion_sort(one, 1);
    check(one[0] == 42, "2: один елемент");

    const int t[] = {2, 4, 8, 16, 32, 64, 128};
    check(binary_search(t, 7, 2) == 0, "3: перший елемент");
    check(binary_search(t, 7, 128) == 6, "3: останній елемент");
    check(binary_search(t, 7, 16) == 3, "3: середина");
    check(binary_search(t, 7, 5) == -1, "3: немає -> -1");
    check(binary_search(NULL, 0, 5) == -1, "3: порожній -> -1");

    const int times[] = {0, 10, 20, 20, 30, 40, 50};
    check(lower_bound(times, 7, 20) == 2 && upper_bound(times, 7, 20) == 4,
          "4: для 20: lower=2, upper=4");
    check(lower_bound(times, 7, 15) == 2 && upper_bound(times, 7, 15) == 2,
          "4: для 15 (немає): обидва = 2");
    check(lower_bound(times, 7, -5) == 0 && upper_bound(times, 7, 99) == 7, "4: краї: 0 і n");
    check(lower_bound(NULL, 0, 1) == 0 && upper_bound(NULL, 0, 1) == 0, "4: порожній -> 0");

    check(count_in_window(times, 7, 15, 35) == 3, "5: [15, 35] -> 20, 20, 30");
    check(count_in_window(times, 7, 20, 20) == 2, "5: межі включно, повтори");
    check(count_in_window(times, 7, 60, 99) == 0, "5: правіше за всі -> 0");
    check(count_in_window(times, 7, 40, 10) == 0, "5: from > to -> 0");

    Drone d1 = {1, 70};
    Drone d2 = {2, 95};
    Drone d3 = {3, 70};
    check(cmp_takeoff(&d2, &d1) < 0 && cmp_takeoff(&d1, &d2) > 0, "6: більший заряд — раніше");
    check(cmp_takeoff(&d1, &d3) < 0 && cmp_takeoff(&d1, &d1) == 0, "6: рівний заряд — менший id раніше");
    Drone d[] = {{1, 70}, {2, 95}, {3, 70}, {4, 100}, {5, 95}};
    sort_for_takeoff(d, 5);
    bool order = d[0].id == 4 && d[1].id == 2 && d[2].id == 5 && d[3].id == 1 && d[4].id == 3;
    check(order, "6: порядок 4, 2, 5, 1, 3");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
