/* Урок 4. Розв'язки вправ: стек, черга, кільцевий буфер
 * Збірка: gcc -std=c11 -Wall -Wextra lesson04_exercises.c -o sol -lm && ./sol
 */

#include <stdbool.h>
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

/* ---------------------------------------------------------------------------
 * Вправа 1 (★). Стек номерів точок маршруту на масиві.
 * stack_push: якщо стек повний (top == STACK_CAP) — повернути false; інакше покласти
 *             value в items[top], збільшити top, повернути true.
 * stack_pop:  якщо порожній — false; інакше зменшити top і віддати items[top] через *out.
 * reverse_route: поклади всі точки route[0..n-1] у стек, потім знімай їх у out.
 *                Повертай кількість записаних в out точок (n або 0 при n > STACK_CAP). */
#define STACK_CAP 16

typedef struct {
    int items[STACK_CAP];
    int top;
} IntStack;

bool stack_push(IntStack *s, int value)
{
    if (s->top == STACK_CAP) {
        return false;
    }
    s->items[s->top] = value;
    s->top++;
    return true;
}

bool stack_pop(IntStack *s, int *out)
{
    if (s->top == 0) {
        return false;
    }
    s->top--;
    *out = s->items[s->top];
    return true;
}

int reverse_route(const int *route, int n, int *out)
{
    if (n > STACK_CAP) {
        return 0;
    }
    IntStack s = {{0}, 0};
    for (int i = 0; i < n; i++) {
        stack_push(&s, route[i]);
    }
    int count = 0;
    int value = 0;
    while (stack_pop(&s, &value)) {
        out[count] = value;
        count++;
    }
    return count;
}

/* ---------------------------------------------------------------------------
 * Вправа 2 (★★). Перевірка дужок у конфігураційному рядку: (), [], {}.
 * Кожна відкрита дужка має бути закрита дужкою ТОГО Ж типу в правильному порядку.
 * Інші символи ігноруй. "{a:[1,2]}" -> true, "([)]" -> false, "((" -> false, "" -> true.
 * Використай локальний масив char stack[64] і лічильник; глибше 64 рівнів — повертай false. */
bool brackets_balanced(const char *text)
{
    char stack[64];
    int top = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char c = text[i];
        if (c == '(' || c == '[' || c == '{') {
            if (top == 64) {
                return false;
            }
            stack[top] = c;
            top++;
        } else if (c == ')' || c == ']' || c == '}') {
            if (top == 0) {
                return false;
            }
            char open = stack[top - 1];
            top--;
            if ((c == ')' && open != '(') || (c == ']' && open != '[') ||
                (c == '}' && open != '{')) {
                return false;
            }
        }
    }
    return top == 0;
}

/* ---------------------------------------------------------------------------
 * Вправа 3 (★★). Один такт планувальника. Черга вже написана (task_queue_*).
 * У черзі — тривалості задач (мс). Виконуй задачі З ПОЧАТКУ черги, поки наступна
 * вміщується в залишок budget_ms. Виконану задачу знімай з черги. Щойно задача не влазить —
 * зупиняйся (порядок порушувати не можна!). Поверни кількість виконаних задач.
 * Підказка: task_queue_peek дозволяє подивитись першу задачу, не знімаючи її. */
#define TASK_CAP 8

typedef struct {
    int items[TASK_CAP];
    int head;
    int count;
} TaskQueue;

bool task_queue_push(TaskQueue *q, int ms)
{
    if (q->count == TASK_CAP) {
        return false;
    }
    q->items[(q->head + q->count) % TASK_CAP] = ms;
    q->count++;
    return true;
}

bool task_queue_peek(const TaskQueue *q, int *out)
{
    if (q->count == 0) {
        return false;
    }
    *out = q->items[q->head];
    return true;
}

bool task_queue_pop(TaskQueue *q, int *out)
{
    if (!task_queue_peek(q, out)) {
        return false;
    }
    q->head = (q->head + 1) % TASK_CAP;
    q->count--;
    return true;
}

int process_tick(TaskQueue *tasks, int budget_ms)
{
    int done = 0;
    int next = 0;
    while (task_queue_peek(tasks, &next) && next <= budget_ms) {
        task_queue_pop(tasks, &next);
        budget_ms -= next;
        done++;
    }
    return done;
}

/* ---------------------------------------------------------------------------
 * Вправа 4 (★★★). Кільцевий буфер історії висоти із ЗАТИРАННЯМ.
 * hist_push: записати в data[head], зсунути head по колу, збільшити count (не більше HIST_CAP).
 * hist_at(i): i = 0 — найстаріший. Найстаріший лежить в (head + HIST_CAP - count) % HIST_CAP. */
#define HIST_CAP 5

typedef struct {
    int data[HIST_CAP];
    int head;
    int count;
} AltHistory;

void hist_push(AltHistory *h, int value)
{
    h->data[h->head] = value;
    h->head = (h->head + 1) % HIST_CAP;
    if (h->count < HIST_CAP) {
        h->count++;
    }
}

int hist_at(const AltHistory *h, int i)
{
    int oldest = (h->head + HIST_CAP - h->count) % HIST_CAP;
    return h->data[(oldest + i) % HIST_CAP];
}

/* ---------------------------------------------------------------------------
 * Вправа 5 (★). Максимальна висота в історії (використай count і hist_at).
 * Для порожньої історії повертай 0. */
int max_in_history(const AltHistory *h)
{
    if (h->count == 0) {
        return 0;
    }
    int best = hist_at(h, 0);
    for (int i = 1; i < h->count; i++) {
        int a = hist_at(h, i);
        if (a > best) {
            best = a;
        }
    }
    return best;
}

/* ---------------------------------------------------------------------------
 * Вправа 6 (★★★). Буфер прийому UART: черга байтів на 8 місць БЕЗ затирання.
 * uart_rx_push: якщо повна — повернути false і НЕ змінювати дані; інакше записати в хвіст.
 * uart_rx_pop: якщо порожня — повернути false; інакше віддати найстаріший байт через *out.
 * Хвіст (куди писати) = (head + count) % UART_RX_CAP. */
#define UART_RX_CAP 8

typedef struct {
    uint8_t data[UART_RX_CAP];
    int head;
    int count;
} UartRx;

bool uart_rx_push(UartRx *rx, uint8_t byte)
{
    if (rx->count == UART_RX_CAP) {
        return false;
    }
    rx->data[(rx->head + rx->count) % UART_RX_CAP] = byte;
    rx->count++;
    return true;
}

bool uart_rx_pop(UartRx *rx, uint8_t *out)
{
    if (rx->count == 0) {
        return false;
    }
    *out = rx->data[rx->head];
    rx->head = (rx->head + 1) % UART_RX_CAP;
    rx->count--;
    return true;
}

int main(void)
{
    IntStack s = {{0}, 0};
    int v = 0;
    check(!stack_pop(&s, &v), "1: з порожнього стека нічого не зняти");
    check(stack_push(&s, 7) && stack_push(&s, 8) && s.top == 2, "1: push двох елементів");
    check(stack_pop(&s, &v) && v == 8 && stack_pop(&s, &v) && v == 7, "1: pop у зворотному порядку");
    bool all = true;
    for (int i = 0; i < STACK_CAP; i++) {
        all = all && stack_push(&s, i);
    }
    check(all && !stack_push(&s, 99) && s.top == STACK_CAP, "1: переповнення -> false");
    const int route[] = {0, 1, 2, 3};
    int back[4] = {0};
    check(reverse_route(route, 4, back) == 4 && back[0] == 3 && back[1] == 2 && back[2] == 1 &&
              back[3] == 0,
          "1: маршрут навпаки 3 2 1 0");
    check(reverse_route(NULL, 0, back) == 0, "1: порожній маршрут -> 0");

    check(brackets_balanced("{a:[1,2],b:(3)}"), "2: правильні вкладені дужки");
    check(brackets_balanced(""), "2: порожній рядок — правильно");
    check(!brackets_balanced("([)]"), "2: перехрещені дужки");
    check(!brackets_balanced("(("), "2: незакриті");
    check(!brackets_balanced("())"), "2: зайва закрита");

    TaskQueue tasks = {{0}, 0, 0};
    task_queue_push(&tasks, 3);
    task_queue_push(&tasks, 4);
    task_queue_push(&tasks, 5);
    task_queue_push(&tasks, 1);
    int first = 0;
    check(process_tick(&tasks, 10) == 2, "3: 3 + 4 влазять у 10 мс, 5 — ні");
    check(tasks.count == 2 && task_queue_peek(&tasks, &first) && first == 5,
          "3: у черзі лишились 5 і 1, порядок той самий");
    check(process_tick(&tasks, 6) == 2 && tasks.count == 0, "3: 5 + 1 = 6 — рівно в бюджет");
    check(process_tick(&tasks, 6) == 0, "3: порожня черга -> 0");

    AltHistory h = {{0}, 0, 0};
    hist_push(&h, 1);
    hist_push(&h, 2);
    check(h.count == 2 && hist_at(&h, 0) == 1 && hist_at(&h, 1) == 2, "4: два записи, ще не повний");
    for (int i = 3; i <= 7; i++) {
        hist_push(&h, i);
    }
    check(h.count == HIST_CAP, "4: розмір не перевищує HIST_CAP");
    check(hist_at(&h, 0) == 3 && hist_at(&h, 4) == 7, "4: найстаріші (1, 2) затерто: 3..7");

    AltHistory alt = {{0}, 0, 0};
    check(max_in_history(&alt) == 0, "5: порожня історія -> 0");
    const int alts[] = {-5, 40, 120, 80, 60, 30, 20};
    for (int i = 0; i < 7; i++) {
        hist_push(&alt, alts[i]);
    }
    check(max_in_history(&alt) == 120, "5: максимум серед 5 останніх = 120");
    hist_push(&alt, 10);
    check(max_in_history(&alt) == 80, "5: 120 витіснено -> 80");
    AltHistory neg = {{0}, 0, 0};
    hist_push(&neg, -7);
    hist_push(&neg, -3);
    check(max_in_history(&neg) == -3, "5: від'ємні висоти (нижче точки зльоту)");

    UartRx q = {{0}, 0, 0};
    uint8_t b = 0;
    check(!uart_rx_pop(&q, &b), "6: з порожньої черги нічого не дістати");
    bool pushed = true;
    for (int i = 0; i < 8; i++) {
        pushed = pushed && uart_rx_push(&q, (uint8_t)(0xA0 + i));
    }
    check(pushed && q.count == 8, "6: 8 байтів поміщаються");
    check(!uart_rx_push(&q, 0xFF) && q.count == 8, "6: дев'ятий байт відкинуто");
    check(uart_rx_pop(&q, &b) && b == 0xA0, "6: першим виходить перший");
    check(uart_rx_push(&q, 0xB0), "6: після pop є місце");
    uint8_t last = 0;
    while (uart_rx_pop(&q, &b)) {
        last = b;
    }
    check(last == 0xB0 && q.count == 0, "6: останнім виходить останній (перехід через край)");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
