/* Тема 4, урок 9. Вправи: критерії тестів, вибір дії failsafe, чекліст, аналіз журналу.
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson09_exercises.c -o ex09 -lm && ./ex09
 *
 * Це та сама логіка, що в src/lesson09_sitl_test.c, але БЕЗ симулятора: чисті функції
 * перевіряються за мілісекунди. Чим більше логіки в таких функціях — тим більше тестів без SITL.
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

/* ★ Вправа 1. Тест пройдено, якщо мотори вимкнено (!armed) і дрон сів не далі max_error_m
 * від дому. Від'ємна відстань означає «невідомо» (немає позиції) — тест НЕ пройдено. */
bool landed_near_home(double distance_from_home_m, bool armed, double max_error_m)
{
    /* TODO */
    (void)distance_from_home_m;
    (void)armed;
    (void)max_error_m;
    return true;
}

typedef enum { ACTION_NONE, ACTION_RTL, ACTION_LAND } FailsafeAction;

/* Стан дрона для вибору дії failsafe. battery_percent = -1 — невідомо. */
typedef struct {
    bool in_air;
    bool gps_ok;
    bool rc_link;
    bool gcs_link;
    int battery_percent;
} DroneState;

/* ★★ Вправа 2. Яку дію виконати? Перевіряй У ТАКОМУ ПОРЯДКУ (перше правило, що спрацювало):
 *   на землі (!in_air)         -> NONE  (на землі нічого не робимо, просто не злітаємо)
 *   немає GPS                  -> LAND  (без позиції додому не долетіти — сідаємо на місці)
 *   батарея < 15 %             -> LAND  (на повернення може не вистачити)
 *   батарея < 30 %             -> RTL
 *   немає RC або немає GCS     -> RTL
 *   інакше                     -> NONE
 * Невідома батарея (-1) не спричиняє дій за правилами про батарею. */
FailsafeAction failsafe_action(const DroneState *s)
{
    /* TODO */
    (void)s;
    return ACTION_RTL;
}

typedef struct {
    const char *name;
    bool passed;
} CheckItem;

/* ★★ Вправа 3. Передпольотний чекліст. Повернути true, якщо ВСІ пункти пройдено.
 * Вказівники на назви непройдених пунктів записати у failed[] (не більше max_failed),
 * їхню кількість — у *failed_count. Порожній чекліст (count == 0) — false:
 * «нічого не перевіряли» не означає «все добре»! */
bool preflight_ok(const CheckItem *items, size_t count, const char **failed, size_t max_failed,
                  size_t *failed_count)
{
    /* TODO */
    (void)items;
    (void)count;
    (void)failed;
    (void)max_failed;
    *failed_count = 0;
    return true;
}

typedef struct {
    double north_m;
    double east_m;
} PointM;

/* ★★ Вправа 4. Найбільша відстань від дому за політ (трек — точки в метрах від дому).
 * Порожній трек — 0. Так після польоту перевіряють, чи не порушено геозону. */
double max_distance_from_home(const PointM *track, size_t count)
{
    /* TODO */
    (void)track;
    (void)count;
    return -1.0;
}

/* ★★★ Вправа 5. Журнал режимів з HEARTBEAT (custom_mode, з повторами), наприклад
 *   {4, 4, 6, 6, 6, 9}  (GUIDED, GUIDED, RTL, RTL, RTL, LAND).
 * Перевір, що режими expected зустрічаються в observed У ТОМУ Ж ПОРЯДКУ
 * (між ними можуть бути інші). Порожній expected — true. */
bool modes_in_order(const uint32_t *observed, size_t n_obs, const uint32_t *expected, size_t n_exp)
{
    /* TODO */
    (void)observed;
    (void)n_obs;
    (void)expected;
    (void)n_exp;
    return false;
}

int main(void)
{
    check(landed_near_home(0.6, false, 5.0), "1: 0.6 м, мотори вимкнено — пройдено");
    check(!landed_near_home(0.6, true, 5.0), "1: мотори ще крутяться — не пройдено");
    check(!landed_near_home(7.0, false, 5.0), "1: 7 м від дому — не пройдено");
    check(!landed_near_home(-1.0, false, 5.0), "1: відстань невідома (-1) — не пройдено");

    DroneState ok_state = {true, true, true, true, 80};
    check(failsafe_action(&ok_state) == ACTION_NONE, "2: усе добре — NONE");
    DroneState ground = {false, false, false, false, 5};
    check(failsafe_action(&ground) == ACTION_NONE, "2: на землі — NONE (навіть з 5 %)");
    DroneState no_gps = {true, false, true, true, 80};
    check(failsafe_action(&no_gps) == ACTION_LAND, "2: немає GPS — LAND");
    DroneState batt10 = {true, true, false, true, 10};
    check(failsafe_action(&batt10) == ACTION_LAND, "2: 10 % — LAND (важливіше за RC)");
    DroneState batt25 = {true, true, true, true, 25};
    check(failsafe_action(&batt25) == ACTION_RTL, "2: 25 % — RTL");
    DroneState no_rc = {true, true, false, true, -1};
    check(failsafe_action(&no_rc) == ACTION_RTL, "2: немає RC, батарея невідома — RTL");
    DroneState unknown = {true, true, true, true, -1};
    check(failsafe_action(&unknown) == ACTION_NONE, "2: батарея невідома, решта OK — NONE");

    CheckItem items[] = {{"пропелери", true}, {"GPS 3D Fix", false}, {"батарея", true},
                         {"failsafe", false}};
    const char *failed[4] = {NULL, NULL, NULL, NULL};
    size_t nf = 99;
    check(!preflight_ok(items, 4, failed, 4, &nf) && nf == 2, "3: 2 пункти не пройдено");
    check(nf == 2 && failed[0] != NULL && strcmp(failed[0], "GPS 3D Fix") == 0 &&
          failed[1] != NULL && strcmp(failed[1], "failsafe") == 0, "3: назви непройдених");
    CheckItem good[] = {{"пропелери", true}, {"батарея", true}};
    check(preflight_ok(good, 2, failed, 4, &nf) && nf == 0, "3: усе пройдено — true");
    check(!preflight_ok(good, 0, failed, 4, &nf), "3: порожній чекліст — false");

    PointM track[] = {{0, 0}, {30, 40}, {60, 80}, {10, 0}};
    check(near(max_distance_from_home(track, 4), 100.0, 1e-9), "4: найдальша точка — 100 м");
    check(near(max_distance_from_home(track, 0), 0.0, 1e-9), "4: порожній трек — 0");

    const uint32_t log[] = {0, 4, 4, 6, 6, 6, 9};
    const uint32_t exp1[] = {4, 6, 9};
    const uint32_t exp2[] = {4, 9};
    const uint32_t exp3[] = {6, 4};
    check(modes_in_order(log, 7, exp1, 3), "5: GUIDED -> RTL -> LAND — так");
    check(modes_in_order(log, 7, exp2, 2), "5: GUIDED -> LAND (між ними RTL) — так");
    check(!modes_in_order(log, 7, exp3, 2), "5: RTL -> GUIDED — не той порядок");
    check(modes_in_order(log, 7, exp1, 0), "5: порожній expected — true");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
