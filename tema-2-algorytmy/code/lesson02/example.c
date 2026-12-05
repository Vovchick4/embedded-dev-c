/* Урок 2. Масиви: пошук, сума, мінімум і максимум
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <stdio.h>

/* Кількість елементів масиву. Працює ТІЛЬКИ для справжнього масиву,
 * а не для вказівника, який прийшов у функцію як параметр. */
#define ARRAY_SIZE(a) ((int)(sizeof(a) / sizeof((a)[0])))

/* Лінійний пошук: індекс першого показу, вищого за threshold, або -1 */
int find_first_above(const int *data, int n, int threshold)
{
    for (int i = 0; i < n; i++) {
        if (data[i] > threshold) {
            return i;
        }
    }
    return -1; /* не знайшли */
}

/* Лінійний пошук точного значення: індекс або -1 */
int find_value(const int *data, int n, int value)
{
    for (int i = 0; i < n; i++) {
        if (data[i] == value) {
            return i;
        }
    }
    return -1;
}

/* Сума всіх елементів */
long long sum(const int *data, int n)
{
    long long total = 0;
    for (int i = 0; i < n; i++) {
        total = total + data[i];
    }
    return total;
}

/* Середнє; для порожнього масиву — 0 (ділити на нуль не можна!) */
double average(const int *data, int n)
{
    if (n <= 0) {
        return 0.0;
    }
    return (double)sum(data, n) / n;
}

/* Індекс максимуму; для порожнього масиву — -1 */
int index_of_max(const int *data, int n)
{
    if (n <= 0) {
        return -1;
    }
    int best = 0; /* припускаємо, що максимум — перший елемент */
    for (int i = 1; i < n; i++) {
        if (data[i] > data[best]) {
            best = i;
        }
    }
    return best;
}

/* Індекс мінімуму; для порожнього масиву — -1 */
int index_of_min(const int *data, int n)
{
    if (n <= 0) {
        return -1;
    }
    int best = 0;
    for (int i = 1; i < n; i++) {
        if (data[i] < data[best]) {
            best = i;
        }
    }
    return best;
}

/* Скільки показів нижче порогу */
int count_below(const int *data, int n, int threshold)
{
    int count = 0;
    for (int i = 0; i < n; i++) {
        if (data[i] < threshold) {
            count = count + 1;
        }
    }
    return count;
}

/* Чому всередині функції ARRAY_SIZE не працює */
void show_decay(const int *data)
{
    printf("sizeof(data) у функції: %d байтів (це розмір вказівника!)\n", (int)sizeof(data));
}

int main(void)
{
    /* Лог висоти, м (запис раз на секунду) */
    const int altitude[] = {0, 12, 35, 61, 88, 104, 120, 118, 121, 95, 60, 22, 0};
    /* Лог заряду батареї, % */
    const int battery[] = {100, 98, 95, 91, 87, 84, 80, 77, 73, 70, 66, 63, 61};
    const int n_alt = ARRAY_SIZE(altitude);
    const int n_bat = ARRAY_SIZE(battery);

    printf("Записів у лозі: %d\n", n_alt);
    printf("sizeof(altitude): %d байтів = %d елементів по %d байти\n", (int)sizeof(altitude),
           n_alt, (int)sizeof(altitude[0]));
    show_decay(altitude);

    printf("\n--- Пошук ---\n");
    int idx = find_first_above(altitude, n_alt, 100);
    printf("Вперше вище 100 м: секунда %d (висота %d м)\n", idx, altitude[idx]);
    printf("Вперше вище 500 м: %d (не знайдено)\n", find_first_above(altitude, n_alt, 500));
    printf("Висота 118 м: індекс %d\n", find_value(altitude, n_alt, 118));

    printf("\n--- Сума і середнє ---\n");
    printf("Сума висот: %lld\n", sum(altitude, n_alt));
    printf("Середня висота: %.4f м\n", average(altitude, n_alt));
    printf("Середнє порожнього логу: %.1f\n", average(NULL, 0));

    printf("\n--- Мінімум і максимум ---\n");
    int i_max = index_of_max(altitude, n_alt);
    printf("Макс. висота: %d м на секунді %d\n", altitude[i_max], i_max);
    int i_min = index_of_min(battery, n_bat);
    printf("Мін. заряд: %d%% на секунді %d\n", battery[i_min], i_min);
    printf("Заряд на початку: %d%%, в кінці: %d%%\n", battery[0], battery[n_bat - 1]);
    printf("Витрачено: %d%%\n", battery[0] - battery[n_bat - 1]);
    printf("Секунд із зарядом < 75%%: %d\n", count_below(battery, n_bat, 75));
    return 0;
}
