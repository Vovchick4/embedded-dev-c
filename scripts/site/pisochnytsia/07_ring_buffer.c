/* Кільцевий буфер із затиранням: історія висоти (тема 2, урок 4) */
#include <stdio.h>
#include <string.h>

#define HIST_CAP 4

typedef struct {
    int data[HIST_CAP];
    int head;   /* куди запишемо наступне значення */
    int count;  /* скільки записів є (не більше HIST_CAP) */
} AltHistory;

void hist_push(AltHistory *h, int value)
{
    h->data[h->head] = value;
    h->head = (h->head + 1) % HIST_CAP;   /* head по колу */
    if (h->count < HIST_CAP) {
        h->count++;
    }
}

int hist_at(const AltHistory *h, int i)   /* i = 0 — найстаріший */
{
    int oldest = (h->head + HIST_CAP - h->count) % HIST_CAP;
    return h->data[(oldest + i) % HIST_CAP];
}

void hist_print(const AltHistory *h)
{
    printf("[");
    for (int i = 0; i < h->count; i++) {
        printf("%s%d", i > 0 ? " " : "", hist_at(h, i));
    }
    printf("] count=%d%s\n", h->count, h->count == HIST_CAP ? " (повний)" : "");
}

int main(void)
{
    AltHistory h;
    memset(&h, 0, sizeof(h));
    int alts[] = {10, 12, 15, 19, 24, 30};
    for (int i = 0; i < 6; i++) {
        hist_push(&h, alts[i]);
        hist_print(&h);
    }
    return 0;
}
