/* Урок 3. Сортування та бінарний пошук
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <stdio.h>
#include <stdlib.h> /* qsort, bsearch */

#define ARRAY_SIZE(a) ((int)(sizeof(a) / sizeof((a)[0])))

void print_array(const char *label, const int *v, int n)
{
    printf("%s", label);
    for (int i = 0; i < n; i++) {
        printf(" %d", v[i]);
    }
    printf("\n");
}

/* Обмін двох int через вказівники */
void swap_int(int *a, int *b)
{
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

/* Сортування бульбашкою: великі числа "спливають" у кінець */
void bubble_sort(int *v, int n)
{
    int swaps = 0;
    for (int pass = 0; pass < n - 1; pass++) {
        for (int i = 0; i < n - 1 - pass; i++) {
            if (v[i] > v[i + 1]) {
                swap_int(&v[i], &v[i + 1]);
                swaps++;
            }
        }
        printf("  прохід %d:", pass + 1);
        print_array("", v, n);
    }
    printf("  обмінів: %d\n", swaps);
}

/* Сортування вставками: беремо наступну "карту" і вставляємо на своє місце */
void insertion_sort(int *v, int n)
{
    for (int i = 1; i < n; i++) {
        int current = v[i];
        int j = i;
        while (j > 0 && v[j - 1] > current) {
            v[j] = v[j - 1]; /* зсуваємо більший елемент праворуч */
            j--;
        }
        v[j] = current;
    }
}

/* Функції порівняння для qsort/bsearch.
 * Отримують адреси двох елементів як const void* і повертають:
 * від'ємне — a раніше за b, 0 — рівні, додатне — a пізніше за b. */
int cmp_int_asc(const void *pa, const void *pb)
{
    int a = *(const int *)pa;
    int b = *(const int *)pb;
    return (a > b) - (a < b); /* -1, 0 або 1 без ризику переповнення */
}

int cmp_int_desc(const void *pa, const void *pb)
{
    return cmp_int_asc(pb, pa); /* поміняли аргументи — отримали спадання */
}

typedef struct {
    char name[8];
    int distance_m; /* відстань від точки старту, м */
} Waypoint;

int cmp_waypoint_by_distance(const void *pa, const void *pb)
{
    const Waypoint *a = (const Waypoint *)pa;
    const Waypoint *b = (const Waypoint *)pb;
    return (a->distance_m > b->distance_m) - (a->distance_m < b->distance_m);
}

/* Бінарний пошук: повертає індекс target або -1. Масив МАЄ бути відсортований. */
int binary_search(const int *v, int n, int target)
{
    int left = 0;
    int right = n - 1;
    int step = 0;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        step++;
        printf("  крок %d: left=%d right=%d mid=%d (v[mid]=%d)\n", step, left, right, mid, v[mid]);
        if (v[mid] == target) {
            return mid;
        }
        if (v[mid] < target) {
            left = mid + 1; /* шукане правіше */
        } else {
            right = mid - 1; /* шукане лівіше */
        }
    }
    return -1;
}

/* Перший індекс, де v[i] >= x; якщо такого немає — n */
int lower_bound(const int *v, int n, int x)
{
    int left = 0;
    int right = n; /* шукаємо у напіввідкритому [left, right) */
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

int main(void)
{
    printf("=== Бульбашка ===\n");
    int a[] = {42, 7, 19, 3, 25};
    print_array("  до:", a, ARRAY_SIZE(a));
    bubble_sort(a, ARRAY_SIZE(a));

    printf("\n=== Вставки ===\n");
    int b[] = {42, 7, 19, 3, 25};
    insertion_sort(b, ARRAY_SIZE(b));
    print_array("  після:", b, ARRAY_SIZE(b));

    printf("\n=== qsort ===\n");
    int c[] = {120, 95, 118, 0, 61, 104};
    qsort(c, ARRAY_SIZE(c), sizeof(c[0]), cmp_int_asc);
    print_array("  за зростанням:", c, ARRAY_SIZE(c));
    qsort(c, ARRAY_SIZE(c), sizeof(c[0]), cmp_int_desc);
    print_array("  за спаданням:", c, ARRAY_SIZE(c));

    Waypoint route[] = {{"WP-A", 850}, {"WP-B", 120}, {"WP-C", 430}};
    qsort(route, ARRAY_SIZE(route), sizeof(route[0]), cmp_waypoint_by_distance);
    printf("  точки за відстанню:");
    for (int i = 0; i < ARRAY_SIZE(route); i++) {
        printf(" %s(%d)", route[i].name, route[i].distance_m);
    }
    printf("\n");

    /* Вказівник на функцію: змінна, яка зберігає адресу функції */
    int (*cmp)(const void *, const void *) = cmp_int_asc;
    int x = 5;
    int y = 9;
    printf("  cmp(5, 9) = %d, cmp(9, 5) = %d, cmp(5, 5) = %d\n", cmp(&x, &y), cmp(&y, &x),
           cmp(&x, &x));

    printf("\n=== Бінарний пошук ===\n");
    const int times[] = {0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75};
    const int n = ARRAY_SIZE(times);
    printf("Шукаємо 55 серед %d міток часу:\n", n);
    int idx = binary_search(times, n, 55);
    printf("  знайдено на індексі %d\n", idx);
    printf("Шукаємо 33:\n");
    int idx2 = binary_search(times, n, 33);
    printf("  результат: %d (не знайдено)\n", idx2);

    printf("\n=== bsearch зі стандартної бібліотеки ===\n");
    int key = 45;
    const int *found = bsearch(&key, times, n, sizeof(times[0]), cmp_int_asc);
    if (found != NULL) {
        printf("bsearch(45): індекс %d\n", (int)(found - times));
    }
    key = 33;
    found = bsearch(&key, times, n, sizeof(times[0]), cmp_int_asc);
    printf("bsearch(33): %s\n", found == NULL ? "NULL (не знайдено)" : "знайдено");

    printf("\n=== lower_bound (власний) ===\n");
    int lb = lower_bound(times, n, 33);
    printf("Перша мітка >= 33: %d (індекс %d)\n", times[lb], lb);
    int lb2 = lower_bound(times, n, 100);
    printf("Перша мітка >= 100: індекс %d = n, тобто немає\n", lb2);
    return 0;
}
