/* Тема 4, урок 4. Вправи: одиниці телеметрії MAVLink і панель оператора.
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson04_exercises.c -o ex04 -lm && ./ex04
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

/* ★ Вправа 1. GLOBAL_POSITION_INT: lat/lon — градуси * 10^7 (int32_t), alt і relative_alt — мм.
 * e7_to_deg: 504501000 -> 50.4501.  deg_to_e7: 50.4501 -> 504501000 (ОКРУГЛЕННЯ, lround!).
 * mm_to_m: 15000 -> 15.0. */
double e7_to_deg(int32_t e7)
{
    /* TODO */
    (void)e7;
    return 0.0;
}

int32_t deg_to_e7(double deg)
{
    /* TODO */
    (void)deg;
    return 0;
}

double mm_to_m(int32_t mm)
{
    /* TODO */
    (void)mm;
    return 0.0;
}

/* ★ Вправа 2. SYS_STATUS.battery_remaining — int8_t, 0..100 або -1 («автопілот не знає»).
 * Рівень для оператора: -1 (або будь-яке від'ємне) -> "НЕВІДОМО", < 20 -> "КРИТИЧНИЙ",
 * < 40 -> "НИЗЬКИЙ", інакше "НОРМА". */
const char *battery_level(int8_t percent)
{
    /* TODO */
    (void)percent;
    return "";
}

/* ★★ Вправа 3. Курс у градусах -> одна з 8 сторін світу:
 * "Пн", "ПнСх", "Сх", "ПдСх", "Пд", "ПдЗх", "Зх", "ПнЗх". Сектор — 45°, "Пн" — від 337.5 до 22.5.
 * Спершу нормалізуй курс у 0..360 (-90 -> 270, 450 -> 90). Підказка: fmod і +360. */
const char *compass_direction(double heading_deg)
{
    /* TODO */
    (void)heading_deg;
    return "";
}

/* ★★ Вправа 4. Швидкості в GLOBAL_POSITION_INT — см/с (int16_t): vx — північ, vy — схід, vz — ВНИЗ.
 * ground_speed: горизонтальна швидкість у м/с (теорема Піфагора).
 * climb_state: vz < -30 -> "набір висоти", vz > 30 -> "зниження", інакше "горизонтально". */
double ground_speed(int16_t vx_cm_s, int16_t vy_cm_s)
{
    /* TODO */
    (void)vx_cm_s;
    (void)vy_cm_s;
    return -1.0;
}

const char *climb_state(int16_t vz_cm_s)
{
    /* TODO */
    (void)vz_cm_s;
    return "";
}

/* ★★ Вправа 5. MAV_CMD_SET_MESSAGE_INTERVAL хоче інтервал у МІКРОСЕКУНДАХ (param2).
 * 2 Гц -> 500000 мкс; 0.5 Гц -> 2000000. rate_hz <= 0 -> -1 («вимкнути повідомлення»). */
float interval_us(double rate_hz)
{
    /* TODO */
    (void)rate_hz;
    return 0.0f;
}

/* ★★★ Вправа 6. Середнє значення, пропускаючи NAN (наприклад, «ще немає даних»).
 * Порожній масив або всі NAN — повернути NAN. Перевірка: isnan(x). */
double average_valid(const double *values, size_t count)
{
    /* TODO */
    (void)values;
    (void)count;
    return 0.0;
}

int main(void)
{
    check(near(e7_to_deg(504501000), 50.4501, 1e-9), "1: 504501000 -> 50.4501°");
    check(near(e7_to_deg(-353632610), -35.363261, 1e-9), "1: від'ємна широта (Канберра)");
    check(deg_to_e7(30.5234) == 305234000, "1: 30.5234° -> 305234000");
    check(deg_to_e7(50.45054971) == 504505497, "1: 50.45054971° -> 504505497 (округлення)");
    check(deg_to_e7(-0.00000006) == -1, "1: -0.00000006° -> -1 (округлення від'ємних)");
    check(near(mm_to_m(195000), 195.0, 1e-9) && near(mm_to_m(-500), -0.5, 1e-9), "1: 195000 мм -> 195 м");

    check(strcmp(battery_level(-1), "НЕВІДОМО") == 0, "2: -1 -> НЕВІДОМО");
    check(strcmp(battery_level(15), "КРИТИЧНИЙ") == 0, "2: 15 -> КРИТИЧНИЙ");
    check(strcmp(battery_level(20), "НИЗЬКИЙ") == 0, "2: 20 -> НИЗЬКИЙ (межа)");
    check(strcmp(battery_level(100), "НОРМА") == 0, "2: 100 -> НОРМА");

    check(strcmp(compass_direction(0), "Пн") == 0 && strcmp(compass_direction(350), "Пн") == 0,
          "3: 0° і 350° -> Пн");
    check(strcmp(compass_direction(90), "Сх") == 0 && strcmp(compass_direction(225), "ПдЗх") == 0,
          "3: 90° -> Сх, 225° -> ПдЗх");
    check(strcmp(compass_direction(-90), "Зх") == 0, "3: -90° -> Зх (нормалізація)");
    check(strcmp(compass_direction(450), "Сх") == 0, "3: 450° -> Сх (нормалізація)");

    check(near(ground_speed(300, 400), 5.0, 1e-9), "4: vx 300, vy 400 см/с -> 5 м/с");
    check(strcmp(climb_state(-200), "набір висоти") == 0, "4: vz -200 (вгору!) -> набір висоти");
    check(strcmp(climb_state(150), "зниження") == 0, "4: vz 150 -> зниження");
    check(strcmp(climb_state(10), "горизонтально") == 0, "4: vz 10 -> горизонтально");

    check(near(interval_us(2.0), 500000.0, 0.5), "5: 2 Гц -> 500000 мкс");
    check(near(interval_us(0.5), 2000000.0, 0.5), "5: 0.5 Гц -> 2000000 мкс");
    check(near(interval_us(0.0), -1.0, 1e-9), "5: 0 Гц -> -1 (вимкнути)");

    double a[] = {NAN, 10.0, NAN, 20.0};
    double all_nan[] = {NAN, NAN};
    check(near(average_valid(a, 4), 15.0, 1e-9), "6: {nan, 10, nan, 20} -> 15");
    check(isnan(average_valid(all_nan, 2)), "6: усі nan -> nan");
    check(isnan(average_valid(a, 0)), "6: порожній масив -> nan");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
