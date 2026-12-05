/* Урок 7. Розв'язки вправ: фільтрація сигналів
 * Збірка: gcc -std=c11 -Wall -Wextra lesson07_exercises.c -o sol -lm && ./sol
 */

#include <math.h>
#include <stdbool.h>
#include <stdio.h>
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

/* float має ~7 значущих цифр, тому допуск більший, ніж для double */
static bool near(float a, float b)
{
    return fabsf(a - b) < 1e-4f;
}

static bool near_arr(const float *a, const float *b, int n)
{
    for (int i = 0; i < n; i++) {
        if (!near(a[i], b[i])) {
            return false;
        }
    }
    return true;
}

/* Вправа 1 (★★). Ковзне середнє за O(1): допиши ma_add.
 * Поки вікно не заповнене — середнє з тих, що є (ділимо на count). Коли повне — найстаріше
 * значення (buf[head]) віднімається від sum і замінюється новим. Цикл по вікну НЕ використовуй. */
#define AVG_N 3

typedef struct {
    float buf[AVG_N];
    int head;
    int count;
    float sum;
} MovingAvg;

float ma_add(MovingAvg *f, float x)
{
    if (f->count == AVG_N) {
        f->sum -= f->buf[f->head];
    } else {
        f->count++;
    }
    f->buf[f->head] = x;
    f->sum += x;
    f->head = (f->head + 1) % AVG_N;
    return f->sum / f->count;
}

/* Вправа 2 (★). Медіана n вимірів (n <= MEDIAN_MAX).
 * Скопіюй values у локальний масив float tmp[MEDIAN_MAX] (оригінал не змінюй!), відсортуй
 * вставками, візьми середній. Для парної кількості — середнє двох середніх. Для n <= 0 — 0. */
#define MEDIAN_MAX 32

float median(const float *values, int n)
{
    if (n <= 0) {
        return 0.0f;
    }
    float tmp[MEDIAN_MAX];
    memcpy(tmp, values, (size_t)n * sizeof(float));
    for (int i = 1; i < n; i++) {
        float cur = tmp[i];
        int j = i;
        while (j > 0 && tmp[j - 1] > cur) {
            tmp[j] = tmp[j - 1];
            j--;
        }
        tmp[j] = cur;
    }
    if (n % 2 == 1) {
        return tmp[n / 2];
    }
    return (tmp[n / 2 - 1] + tmp[n / 2]) / 2.0f;
}

/* Вправа 3 (★★). Медіанний фільтр з вікном 3.
 * out[i] = медіана(signal[i-1], signal[i], signal[i+1]). Перший і останній елементи
 * залишай без змін (у них немає обох сусідів). У out місце на n елементів. */
void median_filter3(const float *signal, int n, float *out)
{
    for (int i = 0; i < n; i++) {
        if (i == 0 || i == n - 1) {
            out[i] = signal[i];
        } else {
            out[i] = median(&signal[i - 1], 3);
        }
    }
}

/* Вправа 4 (★). Експоненційне згладжування.
 * out[0] = signal[0]; out[i] = alpha * signal[i] + (1 - alpha) * out[i-1]. */
void exp_smooth(const float *signal, int n, float alpha, float *out)
{
    for (int i = 0; i < n; i++) {
        if (i == 0) {
            out[i] = signal[0];
        } else {
            out[i] = alpha * signal[i] + (1.0f - alpha) * out[i - 1];
        }
    }
}

/* Вправа 5 (★★★). Відкидання стрибків (глітчів).
 * Перше значення вважаємо правильним (last_good). Якщо |x - last_good| > max_jump —
 * це глітч: в out пиши last_good і НЕ оновлюй його. Інакше пиши x і last_good = x.
 * Повертай кількість відкинутих значень. */
int reject_spikes(const float *signal, int n, float max_jump, float *out)
{
    if (n <= 0) {
        return 0;
    }
    int rejected = 0;
    float last_good = signal[0];
    for (int i = 0; i < n; i++) {
        if (fabsf(signal[i] - last_good) > max_jump) {
            out[i] = last_good;
            rejected++;
        } else {
            out[i] = signal[i];
            last_good = signal[i];
        }
    }
    return rejected;
}

int main(void)
{
    MovingAvg ma;
    memset(&ma, 0, sizeof(ma));
    check(near(ma_add(&ma, 10), 10.0f), "1: перше значення -> 10");
    check(near(ma_add(&ma, 20), 15.0f), "1: (10+20)/2 = 15");
    check(near(ma_add(&ma, 30), 20.0f), "1: (10+20+30)/3 = 20");
    check(near(ma_add(&ma, 40), 30.0f), "1: вікно зсунулось: (20+30+40)/3 = 30");
    check(near(ma_add(&ma, 0), 70.0f / 3.0f) && near(ma.sum, 70.0f), "1: сума вікна 30+40+0 = 70");

    const float m1[] = {3, 1, 2};
    const float m2[] = {4, 1, 3, 2};
    float m3[] = {50, 50, 95, 50, 49};
    check(near(median(m1, 3), 2.0f), "2: непарна кількість");
    check(near(median(m2, 4), 2.5f), "2: парна кількість -> середнє двох");
    check(near(median(m3, 5), 50.0f) && near(m3[2], 95.0f), "2: викид 95 не впливає, оригінал цілий");
    check(near(median(NULL, 0), 0.0f), "2: порожній -> 0");

    const float alt[] = {50, 51, 99, 50, 52, 0, 51};
    const float alt_ok[] = {50, 51, 51, 52, 50, 51, 51};
    float out[8] = {0};
    median_filter3(alt, 7, out);
    check(near_arr(out, alt_ok, 7), "3: глітчі 99 і 0 прибрано");
    const float two[] = {7, 8};
    float out2[2] = {0};
    median_filter3(two, 2, out2);
    check(near_arr(out2, two, 2), "3: два елементи — без змін");

    const float s1[] = {10, 20, 20};
    const float s1_ok[] = {10, 15, 17.5f};
    const float s2[] = {10, 20, 30};
    exp_smooth(s1, 3, 0.5f, out);
    check(near_arr(out, s1_ok, 3), "4: alpha = 0.5");
    exp_smooth(s2, 3, 1.0f, out);
    check(near_arr(out, s2, 3), "4: alpha = 1 — без згладжування");
    out[0] = 123;
    exp_smooth(NULL, 0, 0.3f, out);
    check(near(out[0], 123), "4: порожній сигнал — out не чіпаємо");

    const float r1[] = {50, 51, 95, 52, 53};
    const float r1_ok[] = {50, 51, 51, 52, 53};
    const float r2[] = {50, 90, 91, 52};
    const float r2_ok[] = {50, 50, 50, 52};
    const float r3[] = {10, 15, 20};
    check(reject_spikes(r1, 5, 5, out) == 1 && near_arr(out, r1_ok, 5), "5: стрибок до 95 відкинуто");
    check(reject_spikes(r2, 4, 5, out) == 2 && near_arr(out, r2_ok, 4),
          "5: last_good не оновлюється глітчем");
    check(reject_spikes(r3, 3, 5, out) == 0 && near_arr(out, r3, 3), "5: рівно max_jump — не глітч");
    check(reject_spikes(NULL, 0, 5, out) == 0, "5: порожній сигнал -> 0");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
