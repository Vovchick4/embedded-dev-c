/* Купа: malloc, realloc, free — динамічний масив (тема 1, урок 10) */
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    float *data;
    size_t count;
    size_t capacity;
} FloatVec;

static int vec_push(FloatVec *v, float value)
{
    if (v->count == v->capacity) {
        size_t new_cap = v->capacity == 0 ? 2 : v->capacity * 2;
        float *bigger = realloc(v->data, new_cap * sizeof(float));
        if (bigger == NULL) {
            return 0;                 /* пам'яті немає, старі дані цілі */
        }
        v->data = bigger;
        v->capacity = new_cap;
        printf("  realloc: місткість %zu\n", new_cap);
    }
    v->data[v->count++] = value;
    return 1;
}

int main(void)
{
    FloatVec alt = {NULL, 0, 0};
    for (int i = 0; i < 5; i++) {
        vec_push(&alt, 10.0f + i * 2.5f);
    }
    for (size_t i = 0; i < alt.count; i++) {
        printf("alt[%zu] = %.1f\n", i, alt.data[i]);
    }
    free(alt.data);                   /* кожному malloc/realloc — свій free */
    alt.data = NULL;
    printf("пам'ять звільнено\n");
    return 0;
}
