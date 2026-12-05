/* Урок 7. Фільтрація сигналів датчиків
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <stdbool.h>
#include <stdio.h>
#include <string.h>

/* ---------- Ковзне середнє: O(1) на значення завдяки поточній сумі ---------- */
#define AVG_N 5

typedef struct {
    float buf[AVG_N];
    int head;
    int count;
    float sum;
} MovingAvg;

void ma_init(MovingAvg *f)
{
    memset(f, 0, sizeof(*f));
}

float ma_add(MovingAvg *f, float x)
{
    if (f->count == AVG_N) {
        f->sum -= f->buf[f->head]; /* найстаріше значення виходить з вікна */
    } else {
        f->count++;
    }
    f->buf[f->head] = x;           /* нове записуємо на його місце */
    f->sum += x;
    f->head = (f->head + 1) % AVG_N;
    return f->sum / f->count;
}

/* ---------- Медіана: копія вікна + сортування вставками ---------- */
#define MED_N 5

typedef struct {
    float buf[MED_N];
    int head;
    int count;
} MedianFilter;

void med_init(MedianFilter *f)
{
    memset(f, 0, sizeof(*f));
}

float med_add(MedianFilter *f, float x)
{
    f->buf[f->head] = x;
    f->head = (f->head + 1) % MED_N;
    if (f->count < MED_N) {
        f->count++;
    }
    float tmp[MED_N];
    memcpy(tmp, f->buf, sizeof(tmp)); /* копія: порядок у кільцевому буфері не чіпаємо */
    /* поки вікно не заповнене, дані лежать у перших count комірках — сортуємо лише їх */
    for (int i = 1; i < f->count; i++) {
        float cur = tmp[i];
        int j = i;
        while (j > 0 && tmp[j - 1] > cur) {
            tmp[j] = tmp[j - 1];
            j--;
        }
        tmp[j] = cur;
    }
    if (f->count % 2 == 1) {
        return tmp[f->count / 2];
    }
    return (tmp[f->count / 2 - 1] + tmp[f->count / 2]) / 2.0f;
}

/* ---------- Експоненційне згладжування: одна змінна пам'яті ---------- */
typedef struct {
    float alpha; /* 0..1: наскільки довіряємо новому виміру */
    float value;
    bool first;
} ExpSmoother;

void ema_init(ExpSmoother *f, float alpha)
{
    f->alpha = alpha;
    f->value = 0.0f;
    f->first = true;
}

float ema_add(ExpSmoother *f, float x)
{
    if (f->first) {
        f->value = x; /* перше значення беремо як є */
        f->first = false;
    } else {
        f->value = f->alpha * x + (1.0f - f->alpha) * f->value;
    }
    return f->value;
}

int main(void)
{
    /* Висота з барометра, м: дрон висить на 50 м, на кроці 6 — глітч, з кроку 10 — набір висоти */
    const float raw[] = {50.2f, 49.8f, 50.5f, 50.1f, 49.7f, 50.3f, 95.0f, 50.0f,
                         49.9f, 50.4f, 52.1f, 54.0f, 55.8f, 58.1f, 60.0f};
    const int n = (int)(sizeof(raw) / sizeof(raw[0]));

    MovingAvg avg;
    MedianFilter med;
    ExpSmoother ema;
    ma_init(&avg);
    med_init(&med);
    ema_init(&ema, 0.3f);

    printf(" i   raw    avg5   med5   ema\n");
    for (int i = 0; i < n; i++) {
        float x = raw[i];
        printf("%2d%7.1f%7.1f%7.1f%7.1f%s\n", i, x, ma_add(&avg, x), med_add(&med, x),
               ema_add(&ema, x), i == 6 ? "   <- глітч" : "");
    }
    printf("\nПам'ять фільтрів: avg5 = %d байт, med5 = %d байт, ema = %d байт\n",
           (int)sizeof(avg), (int)sizeof(med), (int)sizeof(ema));
    return 0;
}
