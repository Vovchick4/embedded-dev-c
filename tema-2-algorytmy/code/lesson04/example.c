/* Урок 4. Стек, черга, кільцевий буфер
 * Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example
 */

#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define NAME_LEN 16

/* ---------- Стек на масиві: top — кількість елементів і місце наступного ---------- */
#define STACK_CAP 8

typedef struct {
    char items[STACK_CAP][NAME_LEN];
    int top; /* 0 — порожній */
} NameStack;

void stack_init(NameStack *s)
{
    s->top = 0;
}

bool stack_push(NameStack *s, const char *name)
{
    if (s->top == STACK_CAP) {
        return false; /* переповнення — кажемо про це, а не пишемо за межі */
    }
    snprintf(s->items[s->top], NAME_LEN, "%s", name);
    s->top++;
    return true;
}

/* Знімає верхній елемент і копіює його в out. false — якщо стек порожній. */
bool stack_pop(NameStack *s, char *out)
{
    if (s->top == 0) {
        return false;
    }
    s->top--;
    snprintf(out, NAME_LEN, "%s", s->items[s->top]);
    return true;
}

/* ---------- Черга на масиві: head — звідки читати, count — скільки є ---------- */
#define QUEUE_CAP 4

typedef struct {
    char items[QUEUE_CAP][NAME_LEN];
    int head;
    int count;
} CommandQueue;

void queue_init(CommandQueue *q)
{
    q->head = 0;
    q->count = 0;
}

bool queue_push(CommandQueue *q, const char *cmd)
{
    if (q->count == QUEUE_CAP) {
        return false; /* повна — нову команду відкидаємо */
    }
    int tail = (q->head + q->count) % QUEUE_CAP; /* перше вільне місце */
    snprintf(q->items[tail], NAME_LEN, "%s", cmd);
    q->count++;
    return true;
}

bool queue_pop(CommandQueue *q, char *out)
{
    if (q->count == 0) {
        return false;
    }
    snprintf(out, NAME_LEN, "%s", q->items[q->head]);
    q->head = (q->head + 1) % QUEUE_CAP;
    q->count--;
    return true;
}

/* ---------- Кільцевий буфер із затиранням: історія висоти ---------- */
#define HIST_CAP 4

typedef struct {
    int data[HIST_CAP];
    int head;  /* куди запишемо наступне значення */
    int count; /* скільки записів зараз є (не більше HIST_CAP) */
} AltHistory;

void hist_init(AltHistory *h)
{
    memset(h, 0, sizeof(*h));
}

void hist_push(AltHistory *h, int value)
{
    h->data[h->head] = value;              /* пишемо туди, куди вказує head */
    h->head = (h->head + 1) % HIST_CAP;    /* зсуваємо head по колу */
    if (h->count < HIST_CAP) {
        h->count++;                        /* поки не заповнили — розмір росте */
    }
}

/* i = 0 — найстаріший запис, i = count - 1 — найновіший */
int hist_at(const AltHistory *h, int i)
{
    int oldest = (h->head + HIST_CAP - h->count) % HIST_CAP;
    return h->data[(oldest + i) % HIST_CAP];
}

int hist_latest(const AltHistory *h)
{
    return h->data[(h->head + HIST_CAP - 1) % HIST_CAP];
}

void hist_print(const AltHistory *h)
{
    printf("[");
    for (int i = 0; i < h->count; i++) {
        printf("%s%d", i > 0 ? " " : "", hist_at(h, i));
    }
    printf("] count=%d%s\n", h->count, h->count == HIST_CAP ? " (повний)" : "");
}

/* ---------- Буфер прийому UART: байти, БЕЗ затирання ---------- */
#define UART_RX_CAP 8

typedef struct {
    uint8_t data[UART_RX_CAP];
    uint16_t head;    /* звідки читати */
    uint16_t count;   /* скільки байтів чекає */
    uint32_t dropped; /* скільки байтів загублено через переповнення */
} UartRx;

bool uart_rx_push(UartRx *rx, uint8_t byte)
{
    if (rx->count == UART_RX_CAP) {
        rx->dropped++;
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
    rx->head = (uint16_t)((rx->head + 1) % UART_RX_CAP);
    rx->count--;
    return true;
}

int main(void)
{
    char name[NAME_LEN];

    printf("=== Стек: шлях назад (останній прийшов — перший вийшов) ===\n");
    NameStack crumbs;
    stack_init(&crumbs);
    stack_push(&crumbs, "HOME");
    stack_push(&crumbs, "WP1");
    stack_push(&crumbs, "WP2");
    stack_push(&crumbs, "WP3");
    printf("На вершині: %s, усього: %d\n", crumbs.items[crumbs.top - 1], crumbs.top);
    printf("Повертаємось:");
    while (stack_pop(&crumbs, name)) {
        printf(" %s", name);
    }
    printf("\n");

    printf("\n=== Черга: команди (перший прийшов — перший вийшов) ===\n");
    CommandQueue commands;
    queue_init(&commands);
    queue_push(&commands, "ARM");
    queue_push(&commands, "TAKEOFF 20");
    queue_push(&commands, "GOTO WP1");
    queue_push(&commands, "LAND");
    printf("П'ята команда влізла? %s\n", queue_push(&commands, "RTL") ? "так" : "ні, черга повна");
    int tick = 1;
    while (queue_pop(&commands, name)) {
        printf("  такт %d: виконую %s\n", tick, name);
        tick++;
    }

    printf("\n=== Кільцевий буфер: історія висоти, %d останні записи ===\n", HIST_CAP);
    AltHistory history;
    hist_init(&history);
    const int altitudes[] = {10, 20, 30, 40, 50, 60};
    for (int i = 0; i < 6; i++) {
        hist_push(&history, altitudes[i]);
        printf("push %d -> ", altitudes[i]);
        hist_print(&history);
    }
    printf("Найстаріший: %d, найновіший: %d\n", hist_at(&history, 0), hist_latest(&history));
    printf("Сирий масив data: [%d %d %d %d], head=%d\n", history.data[0], history.data[1],
           history.data[2], history.data[3], history.head);
    printf("Пам'ять структури: %d байт (не росте!)\n", (int)sizeof(history));

    printf("\n=== Буфер UART на %d байтів без затирання ===\n", UART_RX_CAP);
    UartRx rx = {0};
    const char *incoming = "ALT=120;BAT=87";
    for (int i = 0; incoming[i] != '\0'; i++) {
        uart_rx_push(&rx, (uint8_t)incoming[i]);
    }
    printf("Прийшло %d байтів, у буфері %d, загублено %u\n", (int)strlen(incoming), rx.count,
           (unsigned)rx.dropped);
    uint8_t byte;
    printf("Читаємо: ");
    while (uart_rx_pop(&rx, &byte)) {
        printf("%c", byte);
    }
    printf("\n");
    return 0;
}
