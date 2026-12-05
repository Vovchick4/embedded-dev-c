/* Тема 4, урок 5. Вправи: висоти, точки, маска SET_POSITION_TARGET, час місії.
 * РОЗВ'ЯЗОК для викладача — усі перевірки мають бути [OK].
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson05_exercises.c -o ex05 -lm && ./ex05
 */
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define PI 3.14159265358979323846
#define EARTH_RADIUS_M 6371000.0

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

typedef struct {
    double lat_deg;
    double lon_deg;
} LatLon;

/* ★ Вправа 1. Висота над морем (AMSL) з висоти над домом, і навпаки.
 * Дім на 180 м AMSL, хочемо 15 м над домом -> 195 м AMSL. */
double to_amsl(double home_amsl_m, double relative_m)
{
    return home_amsl_m + relative_m;
}

double to_relative(double home_amsl_m, double amsl_m)
{
    return amsl_m - home_amsl_m;
}

/* ★ Вправа 2. Чи набрали висоту? Так, якщо current >= 95 % від target. target <= 0 — false. */
bool altitude_reached(double current_m, double target_m)
{
    if (target_m <= 0.0) {
        return false;
    }
    return current_m >= 0.95 * target_m;
}

/* ★★ Вправа 3. SET_POSITION_TARGET_GLOBAL_INT, поле type_mask: біт = 1 означає «ІГНОРУВАТИ».
 *   біт 0,1,2 — позиція x,y,z;  3,4,5 — швидкість;  6,7,8 — прискорення;
 *   біт 9 — «сила замість прискорення»; біт 10 — yaw; біт 11 — yaw_rate.
 * Побудуй маску «лише позиція»: ігнорувати швидкість, прискорення, yaw і yaw_rate
 * (біти 3..8, 10, 11), біт 9 НЕ ставити. Підказка: (1u << n). */
uint16_t position_only_mask(void)
{
    uint16_t mask = 0;
    for (int bit = 3; bit <= 8; bit++) {
        mask |= (uint16_t)(1u << bit);
    }
    mask |= (uint16_t)(1u << 10);
    mask |= (uint16_t)(1u << 11);
    return mask;
}

/* ★★ Вправа 4. Зсунути точку на north_m на північ і east_m на схід (наближення плоскої Землі):
 *   lat += (north / R) у градусах;   lon += (east / (R * cos(lat у радіанах))) у градусах. */
LatLon offset_m(LatLon origin, double north_m, double east_m)
{
    LatLon r;
    r.lat_deg = origin.lat_deg + (north_m / EARTH_RADIUS_M) * 180.0 / PI;
    r.lon_deg = origin.lon_deg +
                (east_m / (EARTH_RADIUS_M * cos(origin.lat_deg * PI / 180.0))) * 180.0 / PI;
    return r;
}

/* ★★ Вправа 5. Відстань між двома точками, м — формула гаверсинусів (тема 2, урок 9):
 *   h = sin²(Δlat/2) + cos(lat1) * cos(lat2) * sin²(Δlon/2);   d = 2 * R * asin(sqrt(h)) */
double distance_m(LatLon a, LatLon b)
{
    double lat1 = a.lat_deg * PI / 180.0;
    double lat2 = b.lat_deg * PI / 180.0;
    double dlat = lat2 - lat1;
    double dlon = (b.lon_deg - a.lon_deg) * PI / 180.0;
    double h = sin(dlat / 2) * sin(dlat / 2) + cos(lat1) * cos(lat2) * sin(dlon / 2) * sin(dlon / 2);
    return 2.0 * EARTH_RADIUS_M * asin(sqrt(h));
}

/* ★★★ Вправа 6. Оцінка часу місії «зліт -> політ distance_m -> посадка», секунди:
 * набір alt_m зі швидкістю climb, політ зі speed, зниження зі descent. Округли ВГОРУ (ceil).
 * Будь-яка швидкість <= 0 — повернути -1. */
int mission_time_s(double alt_m, double distance_m, double climb_m_s, double speed_m_s,
                   double descent_m_s)
{
    if (climb_m_s <= 0.0 || speed_m_s <= 0.0 || descent_m_s <= 0.0) {
        return -1;
    }
    double t = alt_m / climb_m_s + distance_m / speed_m_s + alt_m / descent_m_s;
    return (int)ceil(t);
}

int main(void)
{
    check(near(to_amsl(180.0, 15.0), 195.0, 1e-9), "1: дім 180 м + 15 м -> 195 м AMSL");
    check(near(to_relative(180.0, 195.0), 15.0, 1e-9), "1: 195 м AMSL -> 15 м над домом");

    check(altitude_reached(9.6, 10.0), "2: 9.6 з 10 м — досягнуто (>= 95 %)");
    check(!altitude_reached(9.4, 10.0), "2: 9.4 з 10 м — ще ні");
    check(!altitude_reached(5.0, 0.0), "2: ціль 0 — некоректна");

    uint16_t m = position_only_mask();
    check(m == 0x0DF8, "3: маска «лише позиція» = 0x0DF8 (3576)");
    check((m & 0x7) == 0 && (m & (1u << 9)) == 0, "3: біти позиції і біт 9 — нулі");

    LatLon home = {50.4501, 30.5234};
    LatLon t = offset_m(home, 50.0, 30.0);
    check(near(t.lat_deg, 50.4505497, 1e-7) && near(t.lon_deg, 30.5238237, 1e-7),
          "4: 50 м пн, 30 м сх від Києва -> 50.4505497, 30.5238237");
    check(near(distance_m(home, t), 58.31, 0.01), "5: відстань до неї 58.31 м");
    LatLon lviv = {49.8397, 24.0297};
    check(near(distance_m(home, lviv) / 1000.0, 467.5, 0.5), "5: Київ — Львів ~467.5 км");
    check(near(distance_m(home, home), 0.0, 1e-9), "5: до самої себе — 0");

    check(mission_time_s(10, 100, 2.5, 10, 1.0) == 24, "6: 4 + 10 + 10 = 24 с");
    check(mission_time_s(15, 58.3, 2.5, 10, 1.5) == 22, "6: 6 + 5.83 + 10 = 21.83 -> 22 с");
    check(mission_time_s(10, 100, 2.5, 0, 1.0) == -1, "6: швидкість 0 -> -1");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
