/* Урок 1. Швидкість алгоритму: рахуємо кроки
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

/* clock_gettime і CLOCK_MONOTONIC — це POSIX, а не чистий C11.
 * Цей рядок (до будь-яких #include) вмикає POSIX-частину заголовків. */
#define _POSIX_C_SOURCE 199309L

#include <stdio.h>
#include <time.h>

#define MAX_N 4000

/* O(1): відповідь за один крок, хоч би скільки було даних */
long long steps_constant(long long n)
{
    (void)n; /* розмір даних не впливає на кількість кроків */
    return 1;
}

/* O(log n): щоразу ділимо задачу навпіл */
long long steps_log(long long n)
{
    long long steps = 0;
    while (n > 1) {
        n = n / 2;
        steps = steps + 1;
    }
    return steps;
}

/* O(n): один прохід по всіх даних */
long long steps_linear(long long n)
{
    long long steps = 0;
    for (long long i = 0; i < n; i++) {
        steps = steps + 1;
    }
    return steps;
}

/* O(n²): кожен елемент порівнюємо з кожним */
long long steps_quadratic(long long n)
{
    long long steps = 0;
    for (long long i = 0; i < n; i++) {
        for (long long j = 0; j < n; j++) {
            steps = steps + 1;
        }
    }
    return steps;
}

/* O(n): сума всіх показів висоти */
long long sum_all(const int *data, int n)
{
    long long sum = 0;
    for (int i = 0; i < n; i++) {
        sum = sum + data[i];
    }
    return sum;
}

/* O(n²): скільки пар однакових показів (кожен з кожним) */
long long count_equal_pairs(const int *data, int n)
{
    long long pairs = 0;
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (data[i] == data[j]) {
                pairs = pairs + 1;
            }
        }
    }
    return pairs;
}

/* Поточний час монотонного годинника в мікросекундах */
long long now_us(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000000LL + ts.tv_nsec / 1000;
}

int main(void)
{
    static int altitudes[MAX_N]; /* static: 16 КБ не на стеку */

    printf("=== Кількість кроків ===\n");
    printf("n\tO(1)\tO(logn)\tO(n)\tO(n^2)\n");
    const long long sizes[] = {10, 100, 1000};
    for (int k = 0; k < 3; k++) {
        long long n = sizes[k];
        printf("%lld\t%lld\t%lld\t%lld\t%lld\n", n, steps_constant(n), steps_log(n),
               steps_linear(n), steps_quadratic(n));
    }

    printf("\n=== Вимірюємо час (у тебе числа будуть інші) ===\n");
    const int counts[] = {1000, 2000, 4000};
    for (int k = 0; k < 3; k++) {
        int n = counts[k];
        for (int i = 0; i < n; i++) {
            altitudes[i] = i % 50; /* "показ висоти" від 0 до 49 */
        }

        long long t0 = now_us();
        long long sum = sum_all(altitudes, n);
        long long t1 = now_us();
        long long pairs = count_equal_pairs(altitudes, n);
        long long t2 = now_us();

        printf("n=%d  сума=%lld за %lld мкс  пари=%lld за %lld мкс\n", n, sum, t1 - t0, pairs,
               t2 - t1);
    }

    printf("\n=== Що це означає для мікроконтролера 168 МГц ===\n");
    const double ops_per_us = 168.0;    /* грубо: 1 проста операція за такт */
    const double loop_budget_us = 2500.0; /* цикл керування 400 Гц = 2.5 мс */
    for (int k = 0; k < 3; k++) {
        long long n = sizes[k];
        double us_linear = n / ops_per_us;
        double us_quadratic = (n * n) / ops_per_us;
        printf("n=%lld: O(n) ~ %.1f мкс, O(n^2) ~ %.1f мкс%s\n", n, us_linear, us_quadratic,
               us_quadratic > loop_budget_us ? "  <- НЕ влазить у 2500 мкс!" : "");
    }
    return 0;
}
