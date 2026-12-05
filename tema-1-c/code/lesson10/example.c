/* Урок 10. Вказівники і пам'ять: стек, купа, malloc/realloc/free, статичний пул.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example */
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* --- Динамічний масив показань висоти (росте за потреби) --- */
typedef struct {
    float *data;      /* пам'ять у купі */
    size_t count;     /* скільки елементів записано */
    size_t capacity;  /* на скільки елементів виділено місця */
} FloatVec;

static bool vec_push(FloatVec *v, float value)
{
    if (v->count == v->capacity) {
        size_t new_cap = v->capacity == 0 ? 2 : v->capacity * 2;
        float *bigger = realloc(v->data, new_cap * sizeof(float));
        if (bigger == NULL) {
            return false;            /* пам'яті немає; старі дані в v->data цілі */
        }
        v->data = bigger;
        v->capacity = new_cap;
        printf("  realloc: місткість %zu\n", new_cap);
    }
    v->data[v->count] = value;
    v->count++;
    return true;
}

static void vec_free(FloatVec *v)
{
    free(v->data);
    v->data = NULL;                  /* щоб випадково не використати звільнену пам'ять */
    v->count = 0;
    v->capacity = 0;
}

/* --- Статичний пул повідомлень: пам'ять виділена один раз, при старті --- */
#define POOL_SIZE 3
typedef struct {
    char text[32];
} Message;

static Message g_pool[POOL_SIZE];
static bool g_used[POOL_SIZE];

static Message *pool_alloc(void)
{
    for (int i = 0; i < POOL_SIZE; i++) {
        if (!g_used[i]) {
            g_used[i] = true;
            return &g_pool[i];
        }
    }
    return NULL;                     /* пул вичерпано - це НЕ аварія, а штатна ситуація */
}

static void pool_free(Message *m)
{
    int index = (int)(m - g_pool);   /* номер комірки = різниця вказівників */
    g_used[index] = false;
}

int main(void)
{
    printf("=== Вказівник ===\n");
    int altitude = 120;
    int *p = &altitude;              /* p зберігає АДРЕСУ altitude */
    printf("altitude = %d, *p = %d\n", altitude, *p);
    *p = 150;                        /* змінюємо altitude через вказівник */
    printf("після *p = 150: altitude = %d\n", altitude);
    printf("sizeof(int) = %zu, sizeof(int *) = %zu\n", sizeof(int), sizeof(int *));

    printf("=== Вказівник і масив ===\n");
    int rpm[4] = {5200, 5150, 5300, 5250};
    int *m = rpm;                    /* ім'я масиву = адреса першого елемента */
    printf("rpm[2] = %d, *(m + 2) = %d\n", rpm[2], *(m + 2));

    printf("=== malloc / free ===\n");
    size_t n = 5;
    int *samples = malloc(n * sizeof(int));
    if (samples == NULL) {
        printf("немає пам'яті\n");
        return 1;
    }
    for (size_t i = 0; i < n; i++) {
        samples[i] = (int)(i * 10);
    }
    printf("samples[4] = %d\n", samples[4]);
    free(samples);
    samples = NULL;

    int *zeros = calloc(4, sizeof(int));   /* calloc заповнює нулями */
    if (zeros != NULL) {
        printf("calloc: %d %d %d %d\n", zeros[0], zeros[1], zeros[2], zeros[3]);
    }
    free(zeros);

    printf("=== Динамічний масив (realloc) ===\n");
    FloatVec alt = {NULL, 0, 0};
    for (int i = 0; i < 5; i++) {
        vec_push(&alt, 10.0f + (float)i * 2.5f);
    }
    printf("записано %zu, остання висота %.1f\n", alt.count, alt.data[alt.count - 1]);
    vec_free(&alt);

    printf("=== Статичний пул (без malloc) ===\n");
    Message *a = pool_alloc();
    Message *b = pool_alloc();
    Message *c = pool_alloc();
    Message *d = pool_alloc();
    snprintf(a->text, sizeof(a->text), "GPS fix");
    printf("a: %s, d: %s\n", a->text, d == NULL ? "NULL (пул повний)" : d->text);
    pool_free(b);
    Message *e = pool_alloc();
    printf("після pool_free(b): e %s b\n", e == b ? "==" : "!=");
    (void)c;
    return 0;
}
