/* Тема 4, урок 1. Вправи: канал телеметрії, час польоту, втрата зв'язку.
 * РОЗВ'ЯЗОК для викладача — усі перевірки мають бути [OK].
 *
 * Збірка (MAVLink не потрібен):
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson01_exercises.c -o ex01 -lm && ./ex01
 *
 * Заміни кожне TODO своїм кодом і запускай, поки всі рядки не стануть [OK].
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

/* Потік MAVLink-повідомлень: розмір одного пакета в байтах і скільки разів на секунду. */
typedef struct {
    const char *name;
    int packet_bytes;
    double rate_hz;
} MessageStream;

/* ★ Вправа 1. Скільки байтів за секунду займає один потік?
 * GLOBAL_POSITION_INT (40 Б) 5 разів на секунду = 200 Б/с. */
double bytes_per_second(const MessageStream *s)
{
    return s->packet_bytes * s->rate_hz;
}

/* ★ Вправа 2. Скільки байтів за секунду пропускає UART зі швидкістю baud?
 * Формат 8N1: на кожен байт 10 бітів (старт + 8 даних + стоп), тема 3, урок 9.
 * baud <= 0 — повернути 0. */
double link_capacity_bytes(long baud)
{
    if (baud <= 0) {
        return 0.0;
    }
    return baud / 10.0;
}

/* ★★ Вправа 3. На скільки відсотків завантажено канал усіма count потоками?
 * Порожній список (count == 0) — 0 %. baud <= 0 — повернути -1 (помилка налаштування). */
double link_load_percent(const MessageStream *streams, size_t count, long baud)
{
    double capacity = link_capacity_bytes(baud);
    if (capacity <= 0.0) {
        return -1.0;
    }
    double total = 0.0;
    for (size_t i = 0; i < count; i++) {
        total += bytes_per_second(&streams[i]);
    }
    return total / capacity * 100.0;
}

/* ★★ Вправа 4. Скільки ХВИЛИН дрон може висіти: батарея capacity_mah мА*год,
 * струм current_a А, у запасі лишаємо reserve_percent %.
 * (ємність * (1 - запас/100)) / 1000 = А*год;  А*год / струм = год;  * 60 = хв.
 * Струм <= 0 — повернути 0. */
double flight_time_min(double capacity_mah, double current_a, double reserve_percent)
{
    if (current_a <= 0.0) {
        return 0.0;
    }
    double usable_ah = capacity_mah * (1.0 - reserve_percent / 100.0) / 1000.0;
    return usable_ah / current_a * 60.0;
}

/* ★★★ Вправа 5. Чи втрачено зв'язок? times_s — моменти (с), коли приходив HEARTBEAT,
 * у порядку зростання, count штук. Втрачено, якщо останній HEARTBEAT був БІЛЬШЕ ніж
 * timeout_s секунд тому, або HEARTBEAT не було взагалі (count == 0). */
bool link_lost(const double *times_s, size_t count, double now_s, double timeout_s)
{
    if (count == 0) {
        return true;
    }
    return now_s - times_s[count - 1] > timeout_s;
}

int main(void)
{
    MessageStream pos = {"GLOBAL_POSITION_INT", 40, 5.0};
    MessageStream hb = {"HEARTBEAT", 21, 1.0};
    check(near(bytes_per_second(&pos), 200.0, 0.01), "1: GLOBAL_POSITION_INT 40 Б x 5 Гц = 200 Б/с");
    check(near(bytes_per_second(&hb), 21.0, 0.01), "1: HEARTBEAT 21 Б x 1 Гц = 21 Б/с");

    check(near(link_capacity_bytes(57600), 5760.0, 0.01), "2: 57600 бод = 5760 Б/с");
    check(near(link_capacity_bytes(921600), 92160.0, 0.01), "2: 921600 бод = 92160 Б/с");
    check(near(link_capacity_bytes(0), 0.0, 0.01), "2: 0 бод = 0");

    MessageStream streams[] = {{"GLOBAL_POSITION_INT", 40, 5.0}, {"SYS_STATUS", 43, 2.0},
                               {"HEARTBEAT", 21, 1.0}, {"ATTITUDE", 40, 10.0}};
    /* 200 + 86 + 21 + 400 = 707 Б/с із 5760 = 12.27 % */
    check(near(link_load_percent(streams, 4, 57600), 12.27, 0.01), "3: 4 потоки на 57600 бод = 12.27 %");
    check(near(link_load_percent(streams, 0, 57600), 0.0, 0.01), "3: порожній список = 0 %");
    check(near(link_load_percent(streams, 4, 0), -1.0, 0.01), "3: baud 0 -> -1");

    check(near(flight_time_min(5000, 15, 20), 16.0, 0.01), "4: 5000 мА*год, 15 А, запас 20 % -> 16 хв");
    check(near(flight_time_min(5000, 0, 20), 0.0, 0.01), "4: струм 0 -> 0");

    double t[] = {1.0, 2.0, 3.0, 4.1};
    check(!link_lost(t, 4, 5.0, 3.0), "5: останній HEARTBEAT 0.9 с тому — зв'язок є");
    check(link_lost(t, 4, 8.0, 3.0), "5: останній 3.9 с тому — втрачено");
    check(link_lost(t, 0, 1.0, 3.0), "5: HEARTBEAT не було — втрачено");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
