/* Урок 2. Розв'язки вправ: пошук, сума, мінімум і максимум
 * Збірка: gcc -std=c11 -Wall -Wextra lesson02_exercises.c -o sol -lm && ./sol
 */

#include <math.h>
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

/* Вправа 1 (★). Середня напруга батареї (В) у масиві volts з n елементів.
 * Для порожнього масиву (n == 0) повертай 0.0. */
double average_voltage(const double *volts, int n)
{
    if (n <= 0) {
        return 0.0;
    }
    double total = 0.0;
    for (int i = 0; i < n; i++) {
        total = total + volts[i];
    }
    return total / n;
}

/* Вправа 2 (★). Індекс ПЕРШОГО показу заряду, нижчого за threshold (%).
 * Якщо такого немає — повертай -1. */
int find_first_below(const int *battery, int n, int threshold)
{
    for (int i = 0; i < n; i++) {
        if (battery[i] < threshold) {
            return i;
        }
    }
    return -1;
}

/* Вправа 3 (★). Скільки показів висоти в діапазоні [low, high] (межі включно). */
int count_in_range(const int *altitude, int n, int low, int high)
{
    int count = 0;
    for (int i = 0; i < n; i++) {
        if (altitude[i] >= low && altitude[i] <= high) {
            count++;
        }
    }
    return count;
}

/* Вправа 4 (★★). Індекси мінімуму і максимуму за ОДИН прохід.
 * Якщо однакових мінімумів (максимумів) кілька — бери ПЕРШИЙ.
 * Для порожнього масиву: обидва індекси -1.
 * Функція повертає структуру — у C так можна, вона копіюється цілком. */
typedef struct {
    int min_index;
    int max_index;
} MinMax;

MinMax find_min_max(const int *data, int n)
{
    MinMax result = {-1, -1};
    if (n <= 0) {
        return result;
    }
    result.min_index = 0;
    result.max_index = 0;
    for (int i = 1; i < n; i++) {
        if (data[i] < data[result.min_index]) {
            result.min_index = i;
        }
        if (data[i] > data[result.max_index]) {
            result.max_index = i;
        }
    }
    return result;
}

/* Вправа 5 (★★). Найбільший набір висоти за одну секунду:
 * максимум різниці altitude[i] - altitude[i-1]. Може бути від'ємним, якщо дрон
 * тільки знижувався. Якщо елементів менше двох — повертай 0. */
int max_climb(const int *altitude, int n)
{
    if (n < 2) {
        return 0;
    }
    int best = altitude[1] - altitude[0];
    for (int i = 2; i < n; i++) {
        int c = altitude[i] - altitude[i - 1];
        if (c > best) {
            best = c;
        }
    }
    return best;
}

/* Вправа 6 (★★★). Найдовша серія ПІДРЯД показів, вищих за threshold.
 * Наприклад, {5, 50, 60, 10, 70, 80, 90, 3} при threshold = 40 -> 3 (70, 80, 90). */
int longest_run_above(const int *data, int n, int threshold)
{
    int best = 0;
    int current = 0;
    for (int i = 0; i < n; i++) {
        if (data[i] > threshold) {
            current++;
            if (current > best) {
                best = current;
            }
        } else {
            current = 0;
        }
    }
    return best;
}

int main(void)
{
    const double v3[] = {12.6, 12.4, 12.2};
    const double v1[] = {11.1};
    check(fabs(average_voltage(v3, 3) - 12.4) < 1e-9, "1: середнє 12.6/12.4/12.2 = 12.4");
    check(average_voltage(NULL, 0) == 0.0, "1: порожній масив -> 0");
    check(fabs(average_voltage(v1, 1) - 11.1) < 1e-9, "1: один елемент");

    const int battery[] = {100, 90, 80, 70, 60, 50};
    check(find_first_below(battery, 6, 75) == 3, "2: перший < 75% на індексі 3");
    check(find_first_below(battery, 6, 101) == 0, "2: межа на початку");
    check(find_first_below(battery, 6, 50) == -1, "2: рівно 50 — НЕ нижче 50 -> -1");
    check(find_first_below(NULL, 0, 50) == -1, "2: порожній -> -1");

    const int alt[] = {0, 10, 50, 100, 150, 100, 40};
    check(count_in_range(alt, 7, 50, 100) == 3, "3: [50, 100] -> 3 (межі включно)");
    check(count_in_range(alt, 7, 200, 300) == 0, "3: нічого не потрапило");
    check(count_in_range(NULL, 0, 0, 10) == 0, "3: порожній -> 0");

    const int mm_data[] = {30, 10, 50, 10, 50};
    const int neg_data[] = {-5, -20, -1};
    MinMax mm = find_min_max(mm_data, 5);
    check(mm.min_index == 1 && mm.max_index == 2, "4: перші мінімум (1) і максимум (2)");
    MinMax neg = find_min_max(neg_data, 3);
    check(neg.min_index == 1 && neg.max_index == 2, "4: від'ємні числа");
    MinMax none = find_min_max(NULL, 0);
    check(none.min_index == -1 && none.max_index == -1, "4: порожній -> -1, -1");

    const int climb[] = {0, 5, 15, 18, 40, 41};
    const int descent[] = {100, 90, 85, 84};
    const int single[] = {7};
    check(max_climb(climb, 6) == 22, "5: найбільший набір 22 м/с");
    check(max_climb(descent, 4) == -1, "5: лише зниження -> -1");
    check(max_climb(single, 1) == 0 && max_climb(NULL, 0) == 0, "5: менше двох елементів -> 0");

    const int r1[] = {5, 50, 60, 10, 70, 80, 90, 3};
    const int r2[] = {50, 60, 70};
    const int r3[] = {1, 2, 3};
    const int r4[] = {41, 40, 41};
    check(longest_run_above(r1, 8, 40) == 3, "6: серія 70, 80, 90");
    check(longest_run_above(r2, 3, 40) == 3, "6: серія до самого кінця");
    check(longest_run_above(r3, 3, 40) == 0, "6: жодного -> 0");
    check(longest_run_above(r4, 3, 40) == 1, "6: рівно поріг не рахується");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
