/* Урок 5. Словники: хеш-таблиця параметрів автопілота
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define NAME_LEN 16  /* ім'я параметра: до 15 символів + '\0' */
#define PARAM_CAP 16 /* кількість комірок таблиці */

typedef struct {
    char name[NAME_LEN];
    float value;
    bool used; /* чи зайнята комірка */
} ParamSlot;

typedef struct {
    ParamSlot slots[PARAM_CAP];
    int count;
} ParamTable;

/* Хеш FNV-1a (32 біти): перетворює рядок на число */
uint32_t hash_fnv1a(const char *s)
{
    uint32_t h = 2166136261u; /* стартове значення ("offset basis") */
    for (int i = 0; s[i] != '\0'; i++) {
        h ^= (uint8_t)s[i]; /* змішали байт */
        h *= 16777619u;     /* помножили на "FNV prime" */
    }
    return h;
}

void table_init(ParamTable *t)
{
    memset(t, 0, sizeof(*t));
}

/* Індекс комірки з цим ім'ям, або першої порожньої на шляху, або -1 (таблиця повна).
 * *probes — скільки комірок переглянули (для навчання). */
int find_slot(const ParamTable *t, const char *name, int *probes)
{
    int start = (int)(hash_fnv1a(name) % PARAM_CAP);
    for (int k = 0; k < PARAM_CAP; k++) {
        int i = (start + k) % PARAM_CAP; /* лінійне зондування: дивимось наступну */
        *probes = k + 1;
        if (!t->slots[i].used || strcmp(t->slots[i].name, name) == 0) {
            return i;
        }
    }
    return -1;
}

/* Додати або змінити. false — ім'я задовге або таблиця повна. */
bool param_set(ParamTable *t, const char *name, float value)
{
    if (strlen(name) >= NAME_LEN) {
        return false;
    }
    int probes = 0;
    int i = find_slot(t, name, &probes);
    if (i < 0) {
        return false;
    }
    if (!t->slots[i].used) {
        snprintf(t->slots[i].name, NAME_LEN, "%s", name);
        t->slots[i].used = true;
        t->count++;
    }
    t->slots[i].value = value;
    return true;
}

/* Прочитати. false — такого параметра немає (і нічого не створюється!). */
bool param_get(const ParamTable *t, const char *name, float *out)
{
    int probes = 0;
    int i = find_slot(t, name, &probes);
    if (i < 0 || !t->slots[i].used) {
        return false;
    }
    *out = t->slots[i].value;
    return true;
}

/* ---------- Альтернатива: відсортований масив + bsearch ---------- */
typedef struct {
    const char *name;
    float value;
} ParamDef;

/* Значення за замовчуванням. ВАЖЛИВО: відсортовано за іменем (strcmp)! */
static const ParamDef DEFAULTS[] = {
    {"BATT_LOW_VOLT", 10.5f}, {"FENCE_ALT_MAX", 100.0f}, {"FENCE_ENABLE", 0.0f},
    {"RTL_ALT", 1500.0f},     {"WPNAV_SPEED", 500.0f},
};
#define DEFAULTS_COUNT ((int)(sizeof(DEFAULTS) / sizeof(DEFAULTS[0])))

int cmp_param_def(const void *pa, const void *pb)
{
    const ParamDef *a = (const ParamDef *)pa;
    const ParamDef *b = (const ParamDef *)pb;
    return strcmp(a->name, b->name);
}

int main(void)
{
    printf("=== Хеш-функція FNV-1a ===\n");
    const char *names[] = {"RTL_ALT", "WPNAV_SPEED", "BATT_LOW_VOLT", "FENCE_ALT_MAX", "RTL_ALTT"};
    for (int k = 0; k < 5; k++) {
        uint32_t h = hash_fnv1a(names[k]);
        printf("  %-14s hash=%10u  %% %d = %2u\n", names[k], (unsigned)h, PARAM_CAP,
               (unsigned)(h % PARAM_CAP));
    }

    printf("\n=== Таблиця параметрів ===\n");
    ParamTable params;
    table_init(&params);
    param_set(&params, "RTL_ALT", 1500);
    param_set(&params, "WPNAV_SPEED", 500);
    param_set(&params, "BATT_LOW_VOLT", 10.5f);
    param_set(&params, "FENCE_ALT_MAX", 100);
    param_set(&params, "FENCE_ENABLE", 1);
    param_set(&params, "ARMING_CHECK", 1);
    printf("Записів: %d з %d комірок\n", params.count, PARAM_CAP);
    for (int i = 0; i < PARAM_CAP; i++) {
        if (params.slots[i].used) {
            int probes = 0;
            find_slot(&params, params.slots[i].name, &probes);
            printf("  [%2d] %-14s = %7.1f  (спроб пошуку: %d)\n", i, params.slots[i].name,
                   params.slots[i].value, probes);
        }
    }

    float v = 0;
    if (param_get(&params, "RTL_ALT", &v)) {
        printf("RTL_ALT = %.0f\n", v);
    }
    param_set(&params, "RTL_ALT", 2000);
    param_get(&params, "RTL_ALT", &v);
    printf("RTL_ALT після зміни = %.0f, записів: %d\n", v, params.count);
    if (!param_get(&params, "RTL_ALTT", &v)) {
        printf("RTL_ALTT (одруківка) — немає, записів так само: %d\n", params.count);
    }
    printf("Задовге ім'я прийнято? %s\n",
           param_set(&params, "THIS_NAME_IS_TOO_LONG", 1) ? "так" : "ні");

    printf("\n=== Підрахунок повідомлень (значення = лічильник) ===\n");
    const char *stream[] = {"HEARTBEAT", "GPS_RAW",  "ATTITUDE", "GPS_RAW",    "ATTITUDE",
                            "HEARTBEAT", "ATTITUDE", "GPS_RAW",  "SYS_STATUS", "ATTITUDE"};
    ParamTable counts;
    table_init(&counts);
    for (int k = 0; k < 10; k++) {
        float c = 0;
        param_get(&counts, stream[k], &c); /* якщо немає — c лишиться 0 */
        param_set(&counts, stream[k], c + 1);
    }
    printf("Різних типів: %d\n", counts.count);
    const char *report[] = {"ATTITUDE", "GPS_RAW", "HEARTBEAT", "SYS_STATUS"};
    for (int k = 0; k < 4; k++) {
        float c = 0;
        param_get(&counts, report[k], &c);
        printf("  %s: %.0f\n", report[k], c);
    }

    printf("\n=== Підрахунок кодів помилок: масив як \"ідеальний хеш\" ===\n");
    const uint8_t errors[] = {7, 3, 7, 7, 12, 3};
    int err_count[256] = {0}; /* код 0..255 — сам собі індекс */
    for (int k = 0; k < 6; k++) {
        err_count[errors[k]]++;
    }
    printf("  код 3: %d, код 7: %d, код 12: %d\n", err_count[3], err_count[7], err_count[12]);

    printf("\n=== Відсортований масив + bsearch ===\n");
    ParamDef key = {"FENCE_ENABLE", 0};
    const ParamDef *d = bsearch(&key, DEFAULTS, DEFAULTS_COUNT, sizeof(DEFAULTS[0]), cmp_param_def);
    if (d != NULL) {
        printf("За замовчуванням %s = %.1f (індекс %d)\n", d->name, d->value, (int)(d - DEFAULTS));
    }
    key.name = "ARMING_CHECK";
    d = bsearch(&key, DEFAULTS, DEFAULTS_COUNT, sizeof(DEFAULTS[0]), cmp_param_def);
    printf("ARMING_CHECK у списку за замовчуванням: %s\n", d == NULL ? "немає" : "є");
    return 0;
}
