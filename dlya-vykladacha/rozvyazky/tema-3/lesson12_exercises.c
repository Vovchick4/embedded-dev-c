/*
 * Тема 3, урок 12. Вправи: тіки FreeRTOS, стек задач, планувальник, черга, пріоритети переривань.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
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

/* Вправа 1 (★): як pdMS_TO_TICKS — мілісекунди в тіки при частоті tick_hz (тіків за секунду):
   ticks = ms * tick_hz / 1000 (дріб відкидається; рахуй у uint64_t, щоб не переповнилось). */
static uint32_t ms_to_ticks(uint32_t ms, uint32_t tick_hz)
{
    return (uint32_t)((uint64_t)ms * tick_hz / 1000U);
}

/* Вправа 2 (★): xTaskCreate приймає розмір стека в СЛОВАХ (на STM32 слово = 4 байти).
   Скільки байтів RAM з'їдять задачі зі стеками stack_words[0..n-1], якщо на кожну ще tcb_bytes
   (службова структура задачі TCB)? */
static uint32_t tasks_ram_bytes(const uint32_t *stack_words, size_t n, uint32_t tcb_bytes)
{
    uint32_t total = 0;
    for (size_t i = 0; i < n; i++) {
        total += stack_words[i] * 4U + tcb_bytes;
    }
    return total;
}

/* Вправа 3 (★★): яку задачу запустить планувальник: серед ГОТОВИХ (ready == true) — з найбільшим
   пріоритетом; якщо таких кілька — першу в масиві. Нікого немає — поверни -1 (працюватиме idle). */
typedef struct {
    const char *name;
    int priority;
    bool ready;
} TaskInfo;

static int pick_task(const TaskInfo *tasks, size_t n)
{
    int best = -1;
    for (size_t i = 0; i < n; i++) {
        if (tasks[i].ready && (best < 0 || tasks[i].priority > tasks[best].priority)) {
            best = (int)i;
        }
    }
    return best;
}

/* Вправа 4 (★★): черга фіксованого розміру (як xQueueCreate(4, sizeof(int))) — на масиві.
   queue_send(q, v): якщо черга повна — false (як xQueueSend з тайм-аутом 0), інакше покласти в хвіст.
   queue_receive(q, &out): якщо порожня — false, інакше забрати з голови (FIFO).
   Хвіст = (head + count) % QUEUE_LEN. */
#define QUEUE_LEN 4
typedef struct {
    int items[QUEUE_LEN];
    int head;    /* звідки читати */
    int count;   /* скільки зараз елементів */
} IntQueue;

static bool queue_send(IntQueue *q, int value)
{
    if (q->count == QUEUE_LEN) {
        return false;
    }
    q->items[(q->head + q->count) % QUEUE_LEN] = value;
    q->count++;
    return true;
}

static bool queue_receive(IntQueue *q, int *out)
{
    if (q->count == 0) {
        return false;
    }
    *out = q->items[q->head];
    q->head = (q->head + 1) % QUEUE_LEN;
    q->count--;
    return true;
}

/* Вправа 5 (★★★): змоделювати витісняльний планувальник на total_ticks тіків.
   Кожна задача «прокидається» на тіках, кратних її period (0, period, 2*period...): pending += 1.
   На кожному тіку (після пробудження) виконується ОДНА одиниця роботи задачі з найбільшим
   пріоритетом серед тих, у кого pending > 0 (рівні пріоритети — перша в масиві), pending -= 1.
   Запиши в out (розмір total_ticks + 1): на кожен тік — перша літера імені задачі, що працювала,
   або '.' якщо ніхто (idle). Задач не більше MAX_SIM_TASKS. */
#define MAX_SIM_TASKS 8
typedef struct {
    const char *name;
    int period;
    int priority;
} PeriodicTask;

static void simulate(const PeriodicTask *tasks, size_t n, int total_ticks, char *out)
{
    int pending[MAX_SIM_TASKS] = {0};
    for (int t = 0; t < total_ticks; t++) {
        for (size_t i = 0; i < n; i++) {
            if (tasks[i].period > 0 && t % tasks[i].period == 0) {
                pending[i]++;
            }
        }
        int best = -1;
        for (size_t i = 0; i < n; i++) {
            if (pending[i] > 0 && (best < 0 || tasks[i].priority > tasks[best].priority)) {
                best = (int)i;
            }
        }
        if (best < 0) {
            out[t] = '.';
        } else {
            pending[best]--;
            out[t] = tasks[best].name[0];
        }
    }
    out[total_ticks] = '\0';
}

/* Вправа 6 (★★): пріоритети переривань Cortex-M: МЕНШЕ число = ВИЩИЙ пріоритет (0 — найвищий).
   Обробник може викликати функції FreeRTOS ...FromISR(), лише якщо його пріоритет НЕ вищий за
   configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY, тобто nvic_prio >= max_syscall (числом).
   Поверни true, якщо можна. (У main.c уроку EXTI має пріоритет 6 при max_syscall = 5.) */
static bool can_call_from_isr(uint32_t nvic_prio, uint32_t max_syscall)
{
    return nvic_prio >= max_syscall;
}

int main(void)
{
    check(ms_to_ticks(50, 1000) == 50, "1: 50 мс при 1000 Гц = 50 тіків");
    check(ms_to_ticks(50, 100) == 5, "1: 50 мс при 100 Гц = 5 тіків");
    check(ms_to_ticks(5, 100) == 0, "1: 5 мс при 100 Гц = 0 (менше за тік!)");
    check(ms_to_ticks(4000000, 1000) == 4000000, "1: великі числа без переповнення");

    const uint32_t stacks[] = {256, 384, 384, 128};
    check(tasks_ram_bytes(stacks, 4, 0) == 4608, "2: задачі з уроку: 1152 слова = 4608 байтів");
    check(tasks_ram_bytes(stacks, 4, 100) == 5008, "2: + TCB по 100 байтів");
    check(tasks_ram_bytes(NULL, 0, 100) == 0, "2: немає задач");

    TaskInfo t[3] = {{"blink", 1, true}, {"sensor", 3, true}, {"telemetry", 1, true}};
    check(pick_task(t, 3) == 1, "3: sensor має найвищий пріоритет");
    t[1].ready = false;
    check(pick_task(t, 3) == 0, "3: sensor спить -> blink (перший з пріоритетом 1)");
    t[0].ready = false;
    t[2].ready = false;
    check(pick_task(t, 3) == -1, "3: усі сплять -> idle");
    check(pick_task(NULL, 0) == -1, "3: порожній список");

    IntQueue q = {{0, 0, 0, 0}, 0, 0};
    int v = 0;
    check(!queue_receive(&q, &v), "4: порожня черга -> false");
    check(queue_send(&q, 1) && queue_send(&q, 2) && queue_send(&q, 3) && queue_send(&q, 4), "4: чотири елементи влізли");
    check(!queue_send(&q, 5), "4: п'ятий — черга повна -> false");
    check(queue_receive(&q, &v) && v == 1, "4: FIFO: першим виходить 1");
    check(queue_send(&q, 5), "4: звільнилось місце -> 5 влізло (хвіст загорнувся)");
    bool order_ok = true;
    const int expected[] = {2, 3, 4, 5};
    for (int i = 0; i < 4; i++) {
        order_ok = order_ok && queue_receive(&q, &v) && v == expected[i];
    }
    check(order_ok && !queue_receive(&q, &v), "4: далі 2, 3, 4, 5, потім порожньо");

    char out[16];
    const PeriodicTask s1[] = {{"A", 2, 2}, {"B", 3, 1}};
    simulate(s1, 2, 6, out);
    check(strcmp(out, "ABABA.") == 0, "5: A важливіша, B — коли A вільна");
    const PeriodicTask s2[] = {{"A", 2, 1}, {"B", 3, 2}};
    simulate(s2, 2, 6, out);
    check(strcmp(out, "BAABA.") == 0, "5: тепер B важливіша");
    const PeriodicTask s3[] = {{"A", 1, 1}, {"B", 2, 0}};
    simulate(s3, 2, 4, out);
    check(strcmp(out, "AAAA") == 0, "5: A займає все — B «голодує»");
    simulate(NULL, 0, 3, out);
    check(strcmp(out, "...") == 0, "5: немає задач -> idle");

    check(can_call_from_isr(6, 5), "6: EXTI з пріоритетом 6 — можна xSemaphoreGiveFromISR");
    check(can_call_from_isr(15, 5), "6: найнижчий пріоритет 15 — можна");
    check(!can_call_from_isr(2, 5), "6: пріоритет 2 вищий за межу — НЕ можна (configASSERT спрацює)");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
