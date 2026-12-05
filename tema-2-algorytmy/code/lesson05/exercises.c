/* Урок 5. Вправи: хеш-таблиця, підрахунки, відсортований масив
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */

#include <math.h>
#include <stdbool.h>
#include <stdint.h>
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

#define NAME_LEN 16 /* до 15 символів + '\0' */
#define PARAM_CAP 8 /* навмисно мала таблиця, щоб були колізії */

typedef struct {
    char name[NAME_LEN];
    float value;
    bool used;
} ParamSlot;

typedef struct {
    ParamSlot slots[PARAM_CAP];
    int count;
} ParamTable;

/* Вправа 1 (★). Хеш FNV-1a (32 біти).
 * h = 2166136261; для кожного байта рядка: h = h XOR байт; h = h * 16777619.
 * Тип uint32_t сам «обрізає» результат до 32 бітів — так і треба.
 * Байт бери як (uint8_t)s[i], щоб українські літери (від'ємні char) не зіпсували результат. */
uint32_t hash_fnv1a(const char *s)
{
    /* TODO: напиши тут свій код */
    (void)s;
    return 0;
}

/* Вправа 2 (★★). Пошук комірки з лінійним зондуванням.
 * Почни з i = hash_fnv1a(name) % PARAM_CAP. Поки не переглянув усі PARAM_CAP комірок:
 *   - комірка вільна (!used)            -> поверни i (тут імені точно немає, сюди можна писати);
 *   - у комірці саме це ім'я (strcmp)   -> поверни i;
 *   - інакше i = (i + 1) % PARAM_CAP.
 * Якщо обійшов усю таблицю — поверни -1 (повна, імені немає). */
int find_slot(const ParamTable *t, const char *name)
{
    /* TODO: напиши тут свій код */
    (void)t;
    (void)name;
    return -2;
}

/* Вправа 3 (★★). Запис і читання через find_slot.
 * param_set: ім'я довжиною >= NAME_LEN або повна таблиця -> false.
 *            Нове ім'я: скопіюй його, used = true, count++. Існуюче — лише нове value.
 * param_get: є -> записати значення в *out і повернути true; немає -> false, нічого не створювати. */
bool param_set(ParamTable *t, const char *name, float value)
{
    /* TODO: напиши тут свій код */
    (void)t;
    (void)name;
    (void)value;
    return false;
}

bool param_get(const ParamTable *t, const char *name, float *out)
{
    /* TODO: напиши тут свій код */
    (void)t;
    (void)name;
    (void)out;
    return false;
}

/* Вправа 4 (★★). Найчастіший код помилки в лозі (коди 0..255).
 * Порахуй у масиві int counts[256] = {0} (код сам собі індекс), потім знайди максимум.
 * Нічия — менший код. Порожній лог (n == 0) -> -1. */
int most_frequent_code(const uint8_t *codes, int n)
{
    /* TODO: напиши тут свій код */
    (void)codes;
    (void)n;
    return -2;
}

/* Вправа 5 (★★★). Завантаж параметри з рядків формату "NAME=VALUE" у таблицю.
 * Рядки без '=' або з порожнім іменем пропускай; ім'я завдовжки >= NAME_LEN — теж.
 * Якщо ім'я повторюється — перемагає останнє. Поверни кількість УСПІШНО записаних рядків.
 * Підказки: strchr(line, '=') -> вказівник на '=' або NULL; довжина імені = eq - line;
 * скопіюй ім'я в char name[NAME_LEN] і допиши '\0'; strtod(eq + 1, NULL) -> double. */
int load_params(ParamTable *t, const char *const *lines, int n)
{
    /* TODO: напиши тут свій код */
    (void)t;
    (void)lines;
    (void)n;
    return -1;
}

/* Вправа 6 (★★). Значення за замовчуванням у ВІДСОРТОВАНОМУ за іменем масиві.
 * Напиши функцію порівняння cmp_param_def (через strcmp полів name) і знайди name
 * за допомогою bsearch. Знайшли -> *out = value, true; ні -> false. */
typedef struct {
    const char *name;
    float value;
} ParamDef;

static const ParamDef DEFAULTS[] = {
    {"BATT_CAPACITY", 5000.0f}, {"BATT_LOW_VOLT", 10.5f}, {"FENCE_ENABLE", 0.0f},
    {"RTL_ALT", 1500.0f},       {"WPNAV_SPEED", 500.0f},
};

int cmp_param_def(const void *pa, const void *pb)
{
    /* TODO: напиши тут свій код */
    (void)pa;
    (void)pb;
    return 0;
}

bool find_default(const char *name, float *out)
{
    /* TODO: напиши тут свій код */
    (void)name;
    (void)out;
    (void)DEFAULTS; /* прибирає попередження, поки функція порожня — видали */
    return false;
}

int main(void)
{
    check(hash_fnv1a("") == 2166136261u, "1: хеш порожнього рядка = 2166136261");
    check(hash_fnv1a("a") == 0xE40C292Cu, "1: хеш \"a\" = 0xE40C292C");
    check(hash_fnv1a("RTL_ALT") == 2165278877u, "1: хеш \"RTL_ALT\" = 2165278877");

    ParamTable t;
    memset(&t, 0, sizeof(t));
    int home = (int)(hash_fnv1a("RTL_ALT") % PARAM_CAP);
    check(find_slot(&t, "RTL_ALT") == home, "2: порожня таблиця -> домашня комірка");
    t.slots[home].used = true;
    snprintf(t.slots[home].name, NAME_LEN, "%s", "OTHER");
    check(find_slot(&t, "RTL_ALT") == (home + 1) % PARAM_CAP, "2: колізія -> наступна комірка");
    for (int i = 0; i < PARAM_CAP; i++) {
        t.slots[i].used = true;
        snprintf(t.slots[i].name, NAME_LEN, "P%d", i);
    }
    check(find_slot(&t, "RTL_ALT") == -1, "2: повна таблиця, імені немає -> -1");
    check(find_slot(&t, "P5") == 5, "2: у повній таблиці існуюче ім'я знаходиться");

    ParamTable p;
    memset(&p, 0, sizeof(p));
    float v = 0;
    check(param_set(&p, "RTL_ALT", 1500) && param_set(&p, "WPNAV_SPEED", 500) && p.count == 2,
          "3: два нові параметри");
    check(param_get(&p, "RTL_ALT", &v) && fabsf(v - 1500) < 1e-3f, "3: читання RTL_ALT");
    check(param_set(&p, "RTL_ALT", 2000) && p.count == 2 && param_get(&p, "RTL_ALT", &v) &&
              fabsf(v - 2000) < 1e-3f,
          "3: перезапис не додає запис");
    check(!param_get(&p, "RTL_ALTT", &v) && p.count == 2, "3: одруківка -> false, нічого не створено");
    check(!param_set(&p, "SIXTEEN_CHARS_XX", 1), "3: ім'я з 16 символів не влазить -> false");
    char nm[NAME_LEN];
    bool filled = true;
    for (int i = 0; i < 6; i++) {
        snprintf(nm, NAME_LEN, "X%d", i);
        filled = filled && param_set(&p, nm, (float)i);
    }
    check(filled && p.count == 8 && !param_set(&p, "ONE_MORE", 1), "3: повна таблиця -> false");
    check(param_get(&p, "X5", &v) && fabsf(v - 5) < 1e-3f, "3: усі 8 знаходяться після колізій");

    const uint8_t e1[] = {7, 3, 7, 7, 12, 3};
    const uint8_t e2[] = {200, 4, 200, 4};
    const uint8_t e3[] = {255};
    check(most_frequent_code(e1, 6) == 7, "4: найчастіший код 7");
    check(most_frequent_code(e2, 4) == 4, "4: нічия -> менший код");
    check(most_frequent_code(e3, 1) == 255, "4: код 255 (край масиву)");
    check(most_frequent_code(NULL, 0) == -1, "4: порожній лог -> -1");

    ParamTable lp;
    memset(&lp, 0, sizeof(lp));
    const char *lines[] = {"RTL_ALT=1500",  "garbage", "=5", "BATT_LOW_VOLT=10.5",
                           "RTL_ALT=2000", "A_VERY_LONG_PARAM_NAME=1"};
    check(load_params(&lp, lines, 6) == 3, "5: три правильні рядки");
    check(lp.count == 2, "5: два різні імені");
    check(param_get(&lp, "RTL_ALT", &v) && fabsf(v - 2000) < 1e-3f, "5: повтор — перемагає останнє");
    check(param_get(&lp, "BATT_LOW_VOLT", &v) && fabsf(v - 10.5f) < 1e-3f, "5: дробове значення");

    ParamDef a = {"AAA", 0};
    ParamDef b = {"BBB", 0};
    check(cmp_param_def(&a, &b) < 0 && cmp_param_def(&b, &a) > 0 && cmp_param_def(&a, &a) == 0,
          "6: порівняння за іменем");
    check(find_default("RTL_ALT", &v) && fabsf(v - 1500) < 1e-3f, "6: RTL_ALT = 1500");
    check(find_default("BATT_CAPACITY", &v) && fabsf(v - 5000) < 1e-3f, "6: перший елемент");
    check(find_default("WPNAV_SPEED", &v) && fabsf(v - 500) < 1e-3f, "6: останній елемент");
    check(!find_default("ARMING_CHECK", &v), "6: немає -> false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
