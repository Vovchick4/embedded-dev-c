// Урок 4. Комутатор, що вчиться: MAC-таблиця і VLAN.
// Порти 1, 2 — VLAN 10 (керування: станція, польотний контролер),
// порти 3, 4 — VLAN 20 (відео: камера, відеоприймач).
// Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_PORTS 8
#define MAX_ENTRIES 32

static const char *BROADCAST = "ff:ff:ff:ff:ff:ff";

typedef struct {
    int vlan;
    char mac[18];
    int port;
} MacEntry;

typedef struct {
    int port_vlan[MAX_PORTS + 1];  // VLAN кожного порту; 0 — порт не використовується
    MacEntry table[MAX_ENTRIES];   // вивчені адреси: (VLAN, MAC) -> порт
    int entries;
} Switch;

static void switch_init(Switch *sw)
{
    memset(sw, 0, sizeof(*sw));
}

static void switch_add_port(Switch *sw, int port, int vlan)
{
    sw->port_vlan[port] = vlan;
}

// Знайти запис (vlan, mac) у таблиці; немає — NULL.
static MacEntry *switch_find(Switch *sw, int vlan, const char *mac)
{
    for (int i = 0; i < sw->entries; i++) {
        if (sw->table[i].vlan == vlan && strcmp(sw->table[i].mac, mac) == 0) {
            return &sw->table[i];
        }
    }
    return NULL;
}

// Кадр прийшов на in_port. Записує в out порти, куди його відправити; повертає їх кількість.
static int switch_receive(Switch *sw, int in_port, const char *src, const char *dst, int out[MAX_PORTS])
{
    int vlan = sw->port_vlan[in_port];

    MacEntry *learned = switch_find(sw, vlan, src);  // 1. вчимося: src живе за портом in_port
    if (learned == NULL && sw->entries < MAX_ENTRIES) {
        learned = &sw->table[sw->entries++];
        learned->vlan = vlan;
        snprintf(learned->mac, sizeof(learned->mac), "%s", src);
    }
    if (learned != NULL) {
        learned->port = in_port;
    }

    MacEntry *known = switch_find(sw, vlan, dst);
    if (strcmp(dst, BROADCAST) != 0 && known != NULL) {  // 2. адресат відомий — тільки туди
        if (known->port == in_port) {
            return 0;  // адресат за тим самим портом — кадр не потрібен
        }
        out[0] = known->port;
        return 1;
    }
    int count = 0;  // 3. невідомий або broadcast — усім портам ЦЬОГО VLAN, крім вхідного
    for (int port = 1; port <= MAX_PORTS; port++) {
        if (port != in_port && sw->port_vlan[port] == vlan) {
            out[count++] = port;
        }
    }
    return count;
}

static int compare_entries(const void *a, const void *b)
{
    const MacEntry *x = a;
    const MacEntry *y = b;
    if (x->vlan != y->vlan) {
        return x->vlan - y->vlan;
    }
    return strcmp(x->mac, y->mac);
}

static void switch_print_table(Switch *sw)
{
    qsort(sw->table, (size_t)sw->entries, sizeof(MacEntry), compare_entries);  // за VLAN, потім за MAC
    printf("MAC-таблиця:\n  VLAN  MAC                 порт\n");
    for (int i = 0; i < sw->entries; i++) {
        printf("  %d    %s   %d\n", sw->table[i].vlan, sw->table[i].mac, sw->table[i].port);
    }
}

static void send_frame(Switch *sw, const char *what, int in_port, const char *src, const char *dst)
{
    int out[MAX_PORTS];
    int count = switch_receive(sw, in_port, src, dst, out);
    printf("%s (порт %d) -> ", what, in_port);
    if (count == 0) {
        printf("нікуди");
    }
    for (int i = 0; i < count; i++) {
        printf("%s%d", i > 0 ? ", " : "", out[i]);
    }
    printf("\n");
}

int main(void)
{
    const char *GCS = "02:00:00:00:00:01";
    const char *FC = "02:00:00:00:00:02";
    const char *CAM = "02:00:00:00:00:03";
    const char *VRX = "02:00:00:00:00:04";

    Switch sw;
    switch_init(&sw);
    switch_add_port(&sw, 1, 10);
    switch_add_port(&sw, 2, 10);
    switch_add_port(&sw, 3, 20);
    switch_add_port(&sw, 4, 20);
    switch_add_port(&sw, 5, 10);  // вільний порт у VLAN 10

    send_frame(&sw, "станція -> контролер (перший кадр)", 1, GCS, FC);
    send_frame(&sw, "контролер -> станція (відповідь)  ", 2, FC, GCS);
    send_frame(&sw, "станція -> контролер (знову)      ", 1, GCS, FC);
    send_frame(&sw, "камера -> broadcast (ARP)         ", 3, CAM, BROADCAST);
    send_frame(&sw, "відеоприймач -> камера            ", 4, VRX, CAM);
    send_frame(&sw, "станція -> камера (інший VLAN!)   ", 1, GCS, CAM);
    printf("\n");
    switch_print_table(&sw);
    return 0;
}
