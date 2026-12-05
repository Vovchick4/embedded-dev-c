// Урок 5. Таблиця маршрутизації і longest prefix match — як роутер вибирає маршрут.
// Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {
    const char *dest;  // для друку, наприклад "10.20.0.0/24"
    uint32_t network;
    int prefix;
    const char *via;   // шлюз; "" — мережа підключена напряму
    const char *dev;   // інтерфейс
} Route;

static uint32_t make_ip(unsigned a, unsigned b, unsigned c, unsigned d)
{
    return ((uint32_t)a << 24) | ((uint32_t)b << 16) | ((uint32_t)c << 8) | (uint32_t)d;
}

static uint32_t mask_of(int prefix)
{
    return prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - prefix);
}

// Серед УСІХ маршрутів, що підходять, перемагає найдовший префікс (найточніший).
static const Route *lookup(const Route table[], size_t count, uint32_t ip)
{
    const Route *best = NULL;
    for (size_t i = 0; i < count; i++) {
        const Route *r = &table[i];
        int matches = (ip & mask_of(r->prefix)) == r->network;
        if (matches && (best == NULL || r->prefix > best->prefix)) {
            best = r;
        }
    }
    return best;
}

int main(void)
{
    // Таблиця роутера наземного пункту (як у виводі `ip route`)
    const Route table[] = {
        {"default", 0, 0, "203.0.113.1", "wan0"},                              // інтернет
        {"192.168.1.0/24", make_ip(192, 168, 1, 0), 24, "", "lan0"},           // ноутбуки операторів
        {"10.20.0.0/16", make_ip(10, 20, 0, 0), 16, "192.168.1.254", "lan0"},  // усі борти — через модем
        {"10.20.7.0/24", make_ip(10, 20, 7, 0), 24, "192.168.1.253", "lan0"},  // борт 7 — через ретранслятор
        {"10.20.7.5/32", make_ip(10, 20, 7, 5), 32, "", "test0"},              // стендовий борт на столі
    };
    const size_t count = sizeof(table) / sizeof(table[0]);

    printf("Таблиця:\n");
    for (size_t i = 0; i < count; i++) {
        const Route *r = &table[i];
        if (r->via[0] == '\0') {
            printf("  %s dev %s\n", r->dest, r->dev);
        } else {
            printf("  %s via %s dev %s\n", r->dest, r->via, r->dev);
        }
    }

    const struct {
        const char *name;
        uint32_t ip;
    } targets[] = {
        {"192.168.1.37", make_ip(192, 168, 1, 37)}, {"10.20.3.9", make_ip(10, 20, 3, 9)},
        {"10.20.7.9", make_ip(10, 20, 7, 9)},       {"10.20.7.5", make_ip(10, 20, 7, 5)},
        {"8.8.8.8", make_ip(8, 8, 8, 8)},
    };
    printf("\nКуди піде пакет:\n");
    for (size_t i = 0; i < sizeof(targets) / sizeof(targets[0]); i++) {
        const Route *r = lookup(table, count, targets[i].ip);
        printf("  %s -> маршрут %s (/%d): ", targets[i].name, r->dest, r->prefix);
        if (r->via[0] == '\0') {
            printf("напряму у %s\n", r->dev);
        } else {
            printf("через %s у %s\n", r->via, r->dev);
        }
    }
    return 0;
}
