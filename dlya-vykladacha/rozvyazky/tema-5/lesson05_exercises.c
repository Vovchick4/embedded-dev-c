// Урок 5. Вправи: longest prefix match, TTL, наступний вузол, шлях пакета, NAT.
// Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// РОЗВ'ЯЗОК для викладача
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

static uint32_t make_ip(unsigned a, unsigned b, unsigned c, unsigned d)
{
    return ((uint32_t)a << 24) | ((uint32_t)b << 16) | ((uint32_t)c << 8) | (uint32_t)d;
}

typedef struct {
    uint32_t network;
    int prefix;
    uint32_t gateway;  // 0 — мережа підключена напряму
    int metric;        // менше — краще
} Route;

// Вправа 1 (★). Чи підходить маршрут для адреси ip? (prefix 0 підходить усім; обережно зі зсувом на 32)
bool route_matches(const Route *r, uint32_t ip)
{
    uint32_t mask = r->prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - r->prefix);
    return (ip & mask) == r->network;
}

// Вправа 2 (★★). Longest prefix match: індекс найкращого маршруту або -1, якщо жоден не підходить.
// Найдовший префікс перемагає. Однаковий префікс — менша метрика. Однакові і префікс, і метрика —
// той, що раніше в таблиці.
int best_route(const Route table[], int count, uint32_t ip)
{
    int best = -1;
    for (int i = 0; i < count; i++) {
        if (!route_matches(&table[i], ip)) {
            continue;
        }
        if (best == -1 || table[i].prefix > table[best].prefix ||
            (table[i].prefix == table[best].prefix && table[i].metric < table[best].metric)) {
            best = i;
        }
    }
    return best;
}

// Вправа 3 (★). Наступний вузол для пакета: шлюз маршруту, а якщо мережа напряму (gateway 0) — сам ip.
// Маршруту немає -> 0 («Network is unreachable»).
uint32_t next_hop(const Route table[], int count, uint32_t ip)
{
    int best = best_route(table, count, ip);
    if (best < 0) {
        return 0;
    }
    return table[best].gateway == 0 ? ip : table[best].gateway;
}

// Вправа 4 (★). Роутер пересилає пакет: зменшує TTL на 1. Якщо після цього TTL == 0 (або він уже
// був 0) — пакет знищується: повернути false (роутер шле назад ICMP "Time exceeded" — на цьому
// працює traceroute). Інакше true і новий *ttl.
bool forward_ttl(int *ttl)
{
    if (*ttl <= 0) {
        return false;
    }
    (*ttl)--;
    return *ttl > 0;
}

// Вправа 5 (★★★). Шлях пакета через кілька роутерів (як traceroute).
// routers — масив роутерів; у кожного таблиця, де next — ІМ'Я наступного роутера ("" — адресат поруч,
// доставити напряму). Маршрут вибирається longest prefix match серед (network, prefix).
// Почати з start, записати в path імена всіх роутерів по дорозі (разом зі start), повернути їх кількість.
// Немає маршруту -> 0. Петля: якщо роутерів у шляху стало більше за ttl (або за max_path) -> 0.
typedef struct {
    uint32_t network;
    int prefix;
    const char *next;
} NamedRoute;

typedef struct {
    const char *name;
    NamedRoute routes[4];
    int count;
} Router;

int trace_path(const Router routers[], int n_routers, const char *start, uint32_t dst, int ttl,
               const char *path[], int max_path)
{
    const char *current = start;
    int length = 0;
    while (true) {
        if (length >= ttl || length >= max_path) {
            return 0;  // петля або занадто довгий шлях
        }
        const Router *router = NULL;
        for (int i = 0; i < n_routers; i++) {
            if (strcmp(routers[i].name, current) == 0) {
                router = &routers[i];
            }
        }
        if (router == NULL) {
            return 0;
        }
        path[length++] = router->name;
        int best = -1;
        for (int i = 0; i < router->count; i++) {
            const NamedRoute *r = &router->routes[i];
            uint32_t mask = r->prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - r->prefix);
            if ((dst & mask) == r->network && (best == -1 || r->prefix > router->routes[best].prefix)) {
                best = i;
            }
        }
        if (best == -1) {
            return 0;
        }
        if (router->routes[best].next[0] == '\0') {
            return length;  // адресат поруч
        }
        current = router->routes[best].next;
    }
}

// Вправа 6 (★★). NAT (маскарадинг). Багато приватних адрес виходять в інтернет з однієї публічної.
// nat_outbound: для пари (приватна ip, порт) повернути публічний порт. Нова пара отримує наступний
// вільний порт, починаючи з 40000; та сама пара — той самий порт. Таблиця повна — повернути -1.
// nat_inbound: за публічним портом знайти пару; немає — повернути false (чужий пакет відкидається).
#define NAT_SIZE 64

typedef struct {
    uint32_t ip[NAT_SIZE];
    int port[NAT_SIZE];
    int public_port[NAT_SIZE];
    int count;
    int next_port;
} Nat;

void nat_init(Nat *nat)
{
    nat->count = 0;
    nat->next_port = 40000;
}

int nat_outbound(Nat *nat, uint32_t ip, int port)
{
    for (int i = 0; i < nat->count; i++) {
        if (nat->ip[i] == ip && nat->port[i] == port) {
            return nat->public_port[i];
        }
    }
    if (nat->count == NAT_SIZE) {
        return -1;
    }
    nat->ip[nat->count] = ip;
    nat->port[nat->count] = port;
    nat->public_port[nat->count] = nat->next_port++;
    return nat->public_port[nat->count++];
}

bool nat_inbound(const Nat *nat, int public_port, uint32_t *ip, int *port)
{
    for (int i = 0; i < nat->count; i++) {
        if (nat->public_port[i] == public_port) {
            *ip = nat->ip[i];
            *port = nat->port[i];
            return true;
        }
    }
    return false;
}

int main(void)
{
    const Route table[] = {
        {0, 0, make_ip(203, 0, 113, 1), 100},                         // 0: default
        {make_ip(192, 168, 1, 0), 24, 0, 0},                          // 1: напряму
        {make_ip(10, 20, 0, 0), 16, make_ip(192, 168, 1, 254), 10},   // 2: борти через модем
        {make_ip(10, 20, 7, 0), 24, make_ip(192, 168, 1, 253), 10},   // 3: борт 7 — ретранслятор
        {make_ip(10, 20, 7, 0), 24, make_ip(192, 168, 1, 252), 5},    // 4: те саме, але краща метрика
    };
    const int count = (int)(sizeof(table) / sizeof(table[0]));

    check(route_matches(&table[2], make_ip(10, 20, 3, 9)), "1: 10.20.3.9 підходить під 10.20.0.0/16");
    check(!route_matches(&table[2], make_ip(10, 21, 0, 1)), "1: 10.21.0.1 не підходить під 10.20.0.0/16");
    check(route_matches(&table[0], make_ip(8, 8, 8, 8)), "1: default (/0) підходить усім");

    check(best_route(table, count, make_ip(10, 20, 3, 9)) == 2, "2: 10.20.3.9 -> /16");
    check(best_route(table, count, make_ip(10, 20, 7, 9)) == 4, "2: 10.20.7.9 -> /24 з меншою метрикою");
    check(best_route(table, count, make_ip(8, 8, 8, 8)) == 0, "2: 8.8.8.8 -> default");
    check(best_route(table + 1, 2, make_ip(8, 8, 8, 8)) == -1, "2: без default -> -1");
    check(best_route(table, 0, make_ip(1, 1, 1, 1)) == -1, "2: порожня таблиця -> -1");

    check(next_hop(table, count, make_ip(192, 168, 1, 37)) == make_ip(192, 168, 1, 37), "3: своя мережа -> сам адресат");
    check(next_hop(table, count, make_ip(10, 20, 3, 9)) == make_ip(192, 168, 1, 254), "3: борт -> модем .254");
    check(next_hop(table + 1, 1, make_ip(8, 8, 8, 8)) == 0 && next_hop(table, count, make_ip(8, 8, 8, 8)) != 0,
          "3: маршруту немає -> 0");

    int ttl = 64;
    check(forward_ttl(&ttl) && ttl == 63, "4: 64 -> 63, пересилаємо");
    ttl = 1;
    check(!forward_ttl(&ttl) && ttl == 0, "4: 1 -> 0, знищуємо");
    ttl = 0;
    check(!forward_ttl(&ttl) && ttl == 0, "4: 0 — знищуємо");

    const uint32_t uav = make_ip(10, 20, 0, 5);
    Router net[] = {
        {"gcs", {{0, 0, "rtr"}}, 1},
        {"rtr", {{make_ip(10, 20, 0, 0), 24, "modem"}, {make_ip(192, 168, 1, 0), 24, ""}}, 2},
        {"modem", {{make_ip(10, 20, 0, 0), 24, ""}, {0, 0, "rtr"}}, 2},
    };
    const char *path[16];
    int len = trace_path(net, 3, "gcs", uav, 64, path, 16);
    check(len == 3 && strcmp(path[0], "gcs") == 0 && strcmp(path[1], "rtr") == 0 && strcmp(path[2], "modem") == 0,
          "5: gcs -> rtr -> modem");
    len = trace_path(net, 3, "rtr", make_ip(192, 168, 1, 10), 64, path, 16);
    check(len == 1 && strcmp(path[0], "rtr") == 0, "5: адресат поруч");
    check(trace_path(net, 3, "rtr", make_ip(8, 8, 8, 8), 64, path, 16) == 0, "5: немає маршруту -> 0");
    net[1].routes[2] = (NamedRoute){0, 0, "modem"};  // помилка конфігурації: default у модем, а модем — назад
    net[1].count = 3;
    check(trace_path(net, 3, "rtr", make_ip(8, 8, 8, 8), 16, path, 16) == 0 &&
              trace_path(net, 3, "gcs", uav, 64, path, 16) == 3,
          "5: петля rtr <-> modem -> 0");

    Nat nat;
    nat_init(&nat);
    const uint32_t laptop = make_ip(192, 168, 1, 37);
    const uint32_t pi = make_ip(192, 168, 1, 50);
    check(nat_outbound(&nat, laptop, 51000) == 40000, "6: перше з'єднання -> 40000");
    check(nat_outbound(&nat, pi, 51000) == 40001, "6: інший пристрій з тим самим портом -> 40001");
    check(nat_outbound(&nat, laptop, 51000) == 40000, "6: та сама пара -> той самий порт");
    uint32_t ip = 0;
    int port = 0;
    check(nat_inbound(&nat, 40001, &ip, &port) && ip == pi && port == 51000, "6: відповідь на 40001 -> Pi:51000");
    check(!nat_inbound(&nat, 45000, &ip, &port), "6: невідомий порт — відкинути");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
