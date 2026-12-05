/* Тема 4, урок 6. Вправи: геозони, генерація маршрутів, батарея на маршрут.
 * РОЗВ'ЯЗОК для викладача — усі перевірки мають бути [OK].
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson06_exercises.c -o ex06 -lm && ./ex06
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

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

/* Точка в метрах від дому */
typedef struct {
    double north_m;
    double east_m;
} PointM;

/* ★ Вправа 1. Точка всередині кола (межа — «всередині»)? Порівнюй квадрати відстаней. */
bool in_circle(PointM p, PointM center, double radius_m)
{
    double dn = p.north_m - center.north_m;
    double de = p.east_m - center.east_m;
    return dn * dn + de * de <= radius_m * radius_m;
}

/* ★★ Вправа 2. Точка всередині полігона з count вершин? Метод променя (ray casting),
 * див. теорію уроку. Менше 3 вершин — не полігон, false. */
bool in_polygon(PointM p, const PointM *poly, size_t count)
{
    if (count < 3) {
        return false;
    }
    bool inside = false;
    size_t j = count - 1;
    for (size_t i = 0; i < count; i++) {
        PointM a = poly[i];
        PointM b = poly[j];
        if ((a.north_m > p.north_m) != (b.north_m > p.north_m)) {
            double x = a.east_m + (p.north_m - a.north_m) * (b.east_m - a.east_m) /
                                      (b.north_m - a.north_m);
            if (p.east_m < x) {
                inside = !inside;
            }
        }
        j = i;
    }
    return inside;
}

/* ★★ Вправа 3. Квадрат зі стороною side_m з центром у домі: 4 вершини в out у порядку
 * північний захід, північний схід, південний схід, південний захід. Повернути кількість
 * точок (4), а для side_m <= 0 — 0. */
size_t square_route(double side_m, PointM out[4])
{
    if (side_m <= 0.0) {
        return 0;
    }
    double h = side_m / 2.0;
    out[0] = (PointM){h, -h};
    out[1] = (PointM){h, h};
    out[2] = (PointM){-h, h};
    out[3] = (PointM){-h, -h};
    return 4;
}

/* ★★ Вправа 4. Довжина маршруту: від дому (0,0) через усі точки по черзі і, якщо
 * return_home, назад додому. Порожній маршрут — 0. Підказка: hypot(dn, de). */
double route_length(const PointM *route, size_t count, bool return_home)
{
    double total = 0.0;
    PointM prev = {0.0, 0.0};
    for (size_t i = 0; i < count; i++) {
        total += hypot(route[i].north_m - prev.north_m, route[i].east_m - prev.east_m);
        prev = route[i];
    }
    if (return_home && count > 0) {
        total += hypot(prev.north_m, prev.east_m);
    }
    return total;
}

/* ★★★ Вправа 5. «Змійка» (як косарка: обстеження поля) у прямокутнику width_m x height_m
 * з центром у домі. Колонки — із заходу на схід з кроком step_m, від east = -width/2,
 * поки east <= width/2 + 0.001. Для кожної колонки — 2 точки:
 *   парна колонка (0, 2, ...):   спершу південь (-height/2), потім північ (+height/2);
 *   непарна (1, 3, ...):         спершу північ, потім південь.
 * Писати не більше max точок. Повернути кількість записаних точок.
 * step_m <= 0 або розміри <= 0 — 0 точок (і жодного нескінченного циклу!). */
size_t snake_route(double width_m, double height_m, double step_m, PointM *out, size_t max)
{
    if (step_m <= 0.0 || width_m <= 0.0 || height_m <= 0.0) {
        return 0;
    }
    double south = -height_m / 2.0;
    double north = height_m / 2.0;
    size_t n = 0;
    int column = 0;
    for (double east = -width_m / 2.0; east <= width_m / 2.0 + 0.001; east += step_m) {
        if (n + 2 > max) {
            break;
        }
        if (column % 2 == 0) {
            out[n++] = (PointM){south, east};
            out[n++] = (PointM){north, east};
        } else {
            out[n++] = (PointM){north, east};
            out[n++] = (PointM){south, east};
        }
        column++;
    }
    return n;
}

/* ★★★ Вправа 6. Чи вистачить батареї облетіти маршрут?
 *   час, год = route_m / speed_m_s / 3600;   потрібно, мА*год = current_a * час * 1000
 *   доступно, мА*год = capacity_mah - used_mah - capacity_mah * reserve_percent / 100
 * Вистачає, якщо потрібно <= доступно. speed_m_s <= 0 — false. */
bool enough_battery(double route_m, double speed_m_s, double current_a, double capacity_mah,
                    double used_mah, double reserve_percent)
{
    if (speed_m_s <= 0.0) {
        return false;
    }
    double hours = route_m / speed_m_s / 3600.0;
    double needed = current_a * hours * 1000.0;
    double available = capacity_mah - used_mah - capacity_mah * reserve_percent / 100.0;
    return needed <= available;
}

int main(void)
{
    PointM home = {0, 0};
    check(in_circle((PointM){30, 40}, home, 60), "1: (30,40) у колі 60 м (відстань 50)");
    check(in_circle((PointM){30, 40}, home, 50), "1: рівно на межі (50 м) — всередині");
    check(!in_circle((PointM){30, 40}, home, 49.9), "1: коло 49.9 м — зовні");
    check(in_circle((PointM){105, 5}, (PointM){100, 0}, 10), "1: коло не в домі: центр (100,0)");

    const PointM zone[] = {{30, 10}, {50, 10}, {50, 40}, {30, 40}};
    check(in_polygon((PointM){40, 25}, zone, 4), "2: (40,25) у прямокутній зоні");
    check(!in_polygon((PointM){40, 50}, zone, 4), "2: (40,50) — праворуч від зони");
    check(!in_polygon((PointM){10, 25}, zone, 4), "2: (10,25) — південніше зони");
    /* Г-подібна зона (увігнута): «виріз» у правому верхньому куті */
    const PointM l_zone[] = {{0, 0}, {0, 30}, {10, 30}, {10, 10}, {30, 10}, {30, 0}};
    check(in_polygon((PointM){5, 20}, l_zone, 6), "2: Г-зона: (5,20) у нижній «ніжці»");
    check(in_polygon((PointM){20, 5}, l_zone, 6), "2: Г-зона: (20,5) у лівій «ніжці»");
    check(!in_polygon((PointM){20, 20}, l_zone, 6), "2: Г-зона: (20,20) у вирізі — зовні");
    check(!in_polygon((PointM){1, 1}, zone, 2), "2: 2 вершини — не полігон");

    PointM sq[4] = {{0, 0}, {0, 0}, {0, 0}, {0, 0}};
    size_t n = square_route(40, sq);
    check(n == 4 && near(sq[0].north_m, 20, 1e-9) && near(sq[0].east_m, -20, 1e-9) &&
          near(sq[2].north_m, -20, 1e-9) && near(sq[2].east_m, 20, 1e-9),
          "3: квадрат 40 м: (20,-20), (20,20), (-20,20), (-20,-20)");
    check(square_route(0, sq) == 0, "3: сторона 0 — порожньо");
    check(near(route_length(sq, 4, true), 176.57, 0.01), "4: квадрат з поверненням — 176.57 м");
    check(near(route_length(sq, 4, false), 148.28, 0.01), "4: без повернення — 148.28 м");
    check(near(route_length(sq, 0, true), 0.0, 1e-9), "4: порожній маршрут — 0");

    PointM snake[32];
    n = snake_route(40, 60, 20, snake, 32);
    check(n == 6, "5: поле 40 x 60, крок 20 -> 3 колонки, 6 точок");
    check(n == 6 && near(snake[0].north_m, -30, 1e-9) && near(snake[0].east_m, -20, 1e-9) &&
          near(snake[2].north_m, 30, 1e-9) && near(snake[2].east_m, 0, 1e-9) &&
          near(snake[5].north_m, 30, 1e-9) && near(snake[5].east_m, 20, 1e-9),
          "5: змійка: пд-пн, пн-пд, пд-пн");
    check(snake_route(40, 60, 0, snake, 32) == 0, "5: крок 0 -> 0 точок (без зависання)");
    check(snake_route(40, 60, 5, snake, 4) == 4, "5: не більше max точок");

    check(enough_battery(1000, 10, 15, 5000, 0, 20), "6: 1 км — вистачає");
    check(!enough_battery(20000, 10, 15, 5000, 1000, 20), "6: 20 км після 1000 мА*год — ні");
    check(!enough_battery(1000, 0, 15, 5000, 0, 20), "6: швидкість 0 — false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
