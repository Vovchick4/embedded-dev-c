/* Тема 4, урок 7. Вправи: параметри ArduPilot — одиниці, param_id без '\0', файли .param.
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson07_exercises.c -o ex07 -lm && ./ex07
 */
#include <ctype.h>
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

/* ★ Вправа 1. WPNAV_SPEED і RTL_ALT зберігаються в САНТИМЕТРАХ (см/с і см).
 * Типова помилка — RTL_ALT = 15, думаючи про метри (вийде 15 см!). */
double cm_to_m(double cm)
{
    /* TODO */
    (void)cm;
    return 0.0;
}

double m_to_cm(double m)
{
    /* TODO */
    (void)m;
    return 0.0;
}

/* ★★ Вправа 2. PARAM_VALUE.param_id — char[16]. Якщо ім'я коротше 16, далі йдуть нулі.
 * Якщо РІВНО 16 символів — '\0' НЕМАЄ зовсім, і printf("%s") чи strcmp() читатимуть
 * чужу пам'ять. Скопіюй id у out[17] і гарантовано постав кінець рядка. */
void param_id_to_string(const char id[16], char out[17])
{
    /* TODO */
    (void)id;
    out[0] = '\0';
}

/* ★★ Вправа 2 (продовження). Зворотне: ім'я -> id[16] для PARAM_SET / PARAM_REQUEST_READ.
 * Порожнє ім'я або довше 16 — false. Невикористані байти — нулі. */
bool param_name_to_id(const char *name, char id[16])
{
    /* TODO */
    (void)name;
    (void)id;
    return false;
}

/* ★★ Вправа 3. Розібрати рядок файлу параметрів. Mission Planner пише "NAME,VALUE",
 * інші — "NAME VALUE" або "NAME\tVALUE". Пробіли на початку/в кінці ігноруй.
 * Порожній рядок, коментар ('#' першим непробільним символом), ім'я довше 16,
 * немає значення або значення не число — false.
 * Підказка: пропусти пробіли, скопіюй символи імені до ',', ' ' або '\t', далі strtod. */
bool parse_param_line(const char *line, char name[17], double *value)
{
    /* TODO */
    (void)line;
    (void)name;
    (void)value;
    return false;
}

/* ★★ Вправа 4. Захист від «товстих пальців»: значення в розумних межах?
 *   WPNAV_SPEED 50..2000 (см/с),  RTL_ALT 200..8000 (см),  FENCE_RADIUS 30..10000 (м).
 * Невідомий параметр — true (не знаємо меж — не заважаємо). */
bool in_safe_range(const char *name, double value)
{
    /* TODO */
    (void)name;
    (void)value;
    return false;
}

/* ★★★ Вправа 5. FENCE_TYPE — бітова маска: 1 "висота", 2 "коло", 4 "полігон", 8 "мін. висота".
 * Записати в out (розміром size) назви ввімкнених типів через кому в порядку бітів,
 * наприклад mask 7 -> "висота,коло,полігон"; mask 0 -> "" (порожній рядок).
 * Повернути кількість увімкнених типів. Підказка: strncat або snprintf з позицією. */
int fence_types(int mask, char *out, size_t size)
{
    /* TODO */
    (void)mask;
    (void)size;
    out[0] = '\0';
    return -1;
}

int main(void)
{
    check(near(cm_to_m(1500), 15.0, 1e-9), "1: RTL_ALT 1500 см -> 15 м");
    check(near(m_to_cm(8.0), 800.0, 1e-9), "1: 8 м/с -> WPNAV_SPEED 800");

    /* id рівно на 16 символів, БЕЗ '\0'; одразу за ним у пам'яті — «сміття» */
    struct {
        char id[16];
        char garbage[4];
    } pv = {{'B', 'A', 'T', 'T', '_', 'L', 'O', 'W', '_', 'T', 'I', 'M', 'E', 'R', '_', 'X'},
            {'Z', 'Z', 'Z', 'Z'}};
    char name[17] = "????????????????";
    param_id_to_string(pv.id, name);
    check(strlen(name) == 16 && strcmp(name, "BATT_LOW_TIMER_X") == 0,
          "2: 16 символів без '\\0' -> \"BATT_LOW_TIMER_X\" (без сміття)");
    char short_id[16] = "RTL_ALT";
    param_id_to_string(short_id, name);
    check(strcmp(name, "RTL_ALT") == 0, "2: коротке ім'я -> \"RTL_ALT\"");
    char id[16];
    memset(id, 'x', sizeof(id));
    check(param_name_to_id("WPNAV_SPEED", id) && memcmp(id, "WPNAV_SPEED\0\0\0\0\0", 16) == 0,
          "2: \"WPNAV_SPEED\" -> 11 букв і 5 нулів");
    check(!param_name_to_id("THIS_NAME_IS_TOO_LONG", id), "2: 21 символ — false");
    check(!param_name_to_id("", id), "2: порожнє ім'я — false");

    double v = 0;
    char pname[17] = "";
    check(parse_param_line("WPNAV_SPEED,1000", pname, &v) && strcmp(pname, "WPNAV_SPEED") == 0 &&
          near(v, 1000, 1e-9), "3: \"WPNAV_SPEED,1000\" (Mission Planner)");
    check(parse_param_line("  RTL_ALT\t1500  ", pname, &v) && strcmp(pname, "RTL_ALT") == 0 &&
          near(v, 1500, 1e-9), "3: таб і пробіли");
    check(parse_param_line("BATT_LOW_VOLT 10.5\n", pname, &v) && near(v, 10.5, 1e-9),
          "3: пробіл і \\n у кінці");
    check(!parse_param_line("# коментар", pname, &v), "3: коментар — false");
    check(!parse_param_line("   ", pname, &v), "3: порожній рядок — false");
    check(!parse_param_line("FENCE_RADIUS,abc", pname, &v), "3: не число — false");
    check(!parse_param_line("FENCE_RADIUS", pname, &v), "3: немає значення — false");

    check(in_safe_range("WPNAV_SPEED", 800), "4: WPNAV_SPEED 800 — норма");
    check(!in_safe_range("WPNAV_SPEED", 8), "4: WPNAV_SPEED 8 (думали м/с) — небезпечно");
    check(!in_safe_range("RTL_ALT", 15), "4: RTL_ALT 15 (думали м) — небезпечно");
    check(in_safe_range("SOMETHING_ELSE", -5), "4: невідомий параметр — true");

    char buf[64] = "?";
    check(fence_types(7, buf, sizeof(buf)) == 3 && strcmp(buf, "висота,коло,полігон") == 0,
          "5: FENCE_TYPE 7 -> висота,коло,полігон");
    check(fence_types(10, buf, sizeof(buf)) == 2 && strcmp(buf, "коло,мін. висота") == 0,
          "5: FENCE_TYPE 10 -> коло,мін. висота");
    check(fence_types(0, buf, sizeof(buf)) == 0 && buf[0] == '\0', "5: FENCE_TYPE 0 -> порожньо");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
