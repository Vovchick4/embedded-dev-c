/* РОЗВ'ЯЗОК (для викладача). */
/* Урок 11. Вправи: обробка помилок і пошук багів.
   Збірка: gcc -std=c11 -Wall -Wextra -g exercises.c -o exercises -lm && ./exercises
   З санітайзерами:
   gcc -std=c11 -Wall -Wextra -g -fsanitize=address,undefined exercises.c -o exercises -lm */
#include <errno.h>
#include <math.h>
#include <stdbool.h>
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

typedef enum {
    ERR_OK = 0,
    ERR_NULL_PTR,     /* передали NULL замість вказівника */
    ERR_DIV_ZERO,     /* ділення на нуль */
    ERR_NOT_FOUND     /* не знайдено */
} ErrorCode;

/* Вправа 1 (★★): розібрати відсоток заряду з рядка (код повернення).
   Допустимо: тільки цифри, значення 0..100. Інакше (порожній рядок, літери, знак "-",
   більше 100) — поверни -1. Підказка: цифра c перетворюється на число як (c - '0').
   Обережно з дуже довгими рядками цифр: зупиняйся, щойно значення перевищило 100. */
int parse_battery_percent(const char *text)
{
    if (text[0] == '\0') {
        return -1;
    }
    int value = 0;
    for (size_t i = 0; text[i] != '\0'; i++) {
        char c = text[i];
        if (c < '0' || c > '9') {
            return -1;
        }
        value = value * 10 + (c - '0');
        if (value > 100) {
            return -1;          /* зупиняємось, поки int не переповнився */
        }
    }
    return value;
}

/* Вправа 2 (★): ділення з кодом помилки.
   out == NULL -> ERR_NULL_PTR; b == 0 -> ERR_DIV_ZERO (out не чіпати);
   інакше *out = a / b і ERR_OK. */
ErrorCode checked_divide(int a, int b, int *out)
{
    if (out == NULL) {
        return ERR_NULL_PTR;
    }
    if (b == 0) {
        return ERR_DIV_ZERO;
    }
    *out = a / b;
    return ERR_OK;
}

/* Вправа 3 (★★): знайти індекс точки маршруту за назвою (strcmp).
   Знайдено: *index_out = індекс, ERR_OK. Не знайдено: ERR_NOT_FOUND. */
ErrorCode find_waypoint(const char *names[], size_t count, const char *name, size_t *index_out)
{
    for (size_t i = 0; i < count; i++) {
        if (strcmp(names[i], name) == 0) {
            *index_out = i;
            return ERR_OK;
        }
    }
    return ERR_NOT_FOUND;
}

/* Вправа 4 (★): текстова назва коду помилки: "OK", "NULL_PTR", "DIV_ZERO", "NOT_FOUND",
   для будь-якого іншого значення — "UNKNOWN". */
const char *error_name(ErrorCode code)
{
    switch (code) {
    case ERR_OK:
        return "OK";
    case ERR_NULL_PTR:
        return "NULL_PTR";
    case ERR_DIV_ZERO:
        return "DIV_ZERO";
    case ERR_NOT_FOUND:
        return "NOT_FOUND";
    }
    return "UNKNOWN";
}

/* Вправа 5 (★★): чи відкривається файл для читання.
   Якщо fopen вдався — закрий файл (fclose) і поверни 0.
   Якщо ні — поверни значення errno (наприклад, ENOENT = "немає такого файлу"). */
int file_status(const char *path)
{
    FILE *f = fopen(path, "r");
    if (f == NULL) {
        return errno;
    }
    fclose(f);
    return 0;
}

/* Вправа 6 (★★★): ЗНАЙДИ І ВИПРАВ БАГИ. Функція має рахувати середню напругу банок.
   Для count == 0 — 0.0. У коді ДВА баги. Скористайся друком або gdb:
   gdb ./exercises, break average_volts, run, next, print sum ... */
double average_volts(const double cells[], size_t count)
{
    if (count == 0) {
        return 0.0;
    }
    double sum = 0.0;                     /* баг 1: int відкидав дробову частину */
    for (size_t i = 0; i < count; i++) {  /* баг 2: цикл починався з 1 */
        sum += cells[i];
    }
    return sum / (double)count;
}

/* Вправа 7 (★★★): ЗНАЙДИ І ВИПРАВ БАГ. Скільки банок мають напругу НЕ ВИЩЕ порогу
   threshold (тобто <= threshold). */
int count_weak_cells(const double cells[], size_t count, double threshold)
{
    int weak = 0;
    for (size_t i = 0; i < count; i++) {
        if (cells[i] <= threshold) {      /* баг: було < замість <= */
            weak++;
        }
    }
    return weak;
}

int main(void)
{
    check(parse_battery_percent("87") == 87, "parse_battery_percent(\"87\") == 87");
    check(parse_battery_percent("0") == 0, "parse_battery_percent(\"0\") == 0");
    check(parse_battery_percent("100") == 100, "parse_battery_percent(\"100\") == 100");
    check(parse_battery_percent("101") == -1, "parse_battery_percent(\"101\") == -1");
    check(parse_battery_percent("") == -1, "parse_battery_percent(\"\") == -1");
    check(parse_battery_percent("8a") == -1, "parse_battery_percent(\"8a\") == -1");
    check(parse_battery_percent("-5") == -1, "parse_battery_percent(\"-5\") == -1");
    check(parse_battery_percent("99999999999999999999") == -1, "parse_battery_percent(дуже довге) == -1");

    int q = 111;
    check(checked_divide(17, 5, &q) == ERR_OK && q == 3, "checked_divide(17, 5) -> OK, 3");
    q = 111;
    check(checked_divide(17, 0, &q) == ERR_DIV_ZERO && q == 111, "checked_divide(17, 0) -> DIV_ZERO");
    check(checked_divide(17, 5, NULL) == ERR_NULL_PTR, "checked_divide(out = NULL) -> NULL_PTR");

    const char *route[] = {"HOME", "WP1", "WP2", "LAND"};
    size_t idx = 99;
    check(find_waypoint(route, 4, "WP2", &idx) == ERR_OK && idx == 2, "find_waypoint(\"WP2\") -> 2");
    check(find_waypoint(route, 4, "HOME", &idx) == ERR_OK && idx == 0, "find_waypoint(\"HOME\") -> 0");
    check(find_waypoint(route, 4, "WP9", &idx) == ERR_NOT_FOUND, "find_waypoint(\"WP9\") -> NOT_FOUND");
    check(find_waypoint(route, 0, "HOME", &idx) == ERR_NOT_FOUND, "find_waypoint(порожній) -> NOT_FOUND");

    check(strcmp(error_name(ERR_OK), "OK") == 0, "error_name(ERR_OK)");
    check(strcmp(error_name(ERR_DIV_ZERO), "DIV_ZERO") == 0, "error_name(ERR_DIV_ZERO)");
    check(strcmp(error_name((ErrorCode)77), "UNKNOWN") == 0, "error_name(77) == UNKNOWN");

    check(file_status("/dev/null") == 0, "file_status(\"/dev/null\") == 0");
    check(file_status("/no/such/dir/flight.log") == ENOENT, "file_status(немає файлу) == ENOENT");

    double cells[] = {4.0, 3.8, 3.9, 4.1};
    check(fabs(average_volts(cells, 4) - 3.95) < 1e-9, "average_volts({4.0, 3.8, 3.9, 4.1}) == 3.95");
    double one[] = {3.7};
    check(fabs(average_volts(one, 1) - 3.7) < 1e-9, "average_volts({3.7}) == 3.7");
    check(fabs(average_volts(cells, 0)) < 1e-9, "average_volts(порожній) == 0");

    double pack[] = {3.5, 3.6, 3.7, 3.8};
    check(count_weak_cells(pack, 4, 3.6) == 2, "count_weak_cells(поріг 3.6) == 2");
    check(count_weak_cells(pack, 4, 3.0) == 0, "count_weak_cells(поріг 3.0) == 0");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
