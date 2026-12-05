// Урок 3. Вправи: калькулятор підмереж на бітових операціях (тема 2, урок 10).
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

// Допоміжна: зібрати адресу з чотирьох чисел (готова, не змінюй).
static uint32_t make_ip(unsigned a, unsigned b, unsigned c, unsigned d)
{
    return ((uint32_t)a << 24) | ((uint32_t)b << 16) | ((uint32_t)c << 8) | (uint32_t)d;
}

// Вправа 1 (★). Число -> "a.b.c.d" у буфер out (щонайменше 16 байтів).
void ip_to_string(uint32_t ip, char out[16])
{
    snprintf(out, 16, "%u.%u.%u.%u", (unsigned)(ip >> 24), (unsigned)((ip >> 16) & 0xFF),
             (unsigned)((ip >> 8) & 0xFF), (unsigned)(ip & 0xFF));
}

// Вправа 2 (★★). Рядок "a.b.c.d" -> число. Рівно 4 частини, кожна — тільки цифри (1–3 шт.),
// значення 0..255. Успіх — true і результат в *out; інакше false, *out не змінювати.
bool parse_ip(const char *text, uint32_t *out)
{
    uint32_t result = 0;
    const char *p = text;
    for (int part = 0; part < 4; part++) {
        int digits = 0;
        unsigned value = 0;
        while (*p >= '0' && *p <= '9') {
            value = value * 10 + (unsigned)(*p - '0');
            digits++;
            p++;
            if (digits > 3) {
                return false;
            }
        }
        if (digits == 0 || value > 255) {
            return false;
        }
        result = (result << 8) | value;
        if (part < 3) {
            if (*p != '.') {
                return false;
            }
            p++;
        }
    }
    if (*p != '\0') {
        return false;
    }
    *out = result;
    return true;
}

// Вправа 3 (★★). Розбір CIDR "192.168.10.37/26": адреса + префікс 0..32.
// Невірний формат (немає '/', префікс не число або > 32, погана адреса) -> false.
// Підказка: strchr знайде '/', адресу скопіюй в окремий буфер і передай у parse_ip.
bool parse_cidr(const char *text, uint32_t *ip, int *prefix)
{
    const char *slash = strchr(text, '/');
    if (slash == NULL) {
        return false;
    }
    size_t addr_len = (size_t)(slash - text);
    char addr[16];
    if (addr_len >= sizeof(addr)) {
        return false;
    }
    memcpy(addr, text, addr_len);
    addr[addr_len] = '\0';

    const char *p = slash + 1;
    int value = 0;
    int digits = 0;
    while (*p >= '0' && *p <= '9' && digits < 3) {
        value = value * 10 + (*p - '0');
        digits++;
        p++;
    }
    if (digits == 0 || *p != '\0' || value > 32) {
        return false;
    }
    uint32_t parsed = 0;
    if (!parse_ip(addr, &parsed)) {
        return false;
    }
    *ip = parsed;
    *prefix = value;
    return true;
}

// Вправа 4 (★★). Усе про підмережу. mask — prefix одиниць зліва (обережно з prefix = 0:
// зсув 32-бітного числа на 32 — невизначена поведінка!).
// hosts — кількість адрес для пристроїв: 2^(32-prefix) - 2; для /31 — 2 (канал точка-точка),
// для /32 — 1 (одна адреса). first_host/last_host для /31 і /32 — перша і остання адреси блоку.
typedef struct {
    uint32_t mask;
    uint32_t network;
    uint32_t broadcast;
    uint32_t first_host;
    uint32_t last_host;
    uint64_t hosts;
} Subnet;

Subnet calc_subnet(uint32_t ip, int prefix)
{
    Subnet s = {0};
    s.mask = prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - prefix);
    s.network = ip & s.mask;
    s.broadcast = s.network | ~s.mask;
    if (prefix >= 31) {
        s.first_host = s.network;
        s.last_host = s.broadcast;
        s.hosts = prefix == 31 ? 2 : 1;
    } else {
        s.first_host = s.network + 1;
        s.last_host = s.broadcast - 1;
        s.hosts = (1ull << (32 - prefix)) - 2;
    }
    return s;
}

// Вправа 5 (★). Чи в одній мережі дві адреси при заданому префіксі?
bool same_subnet(uint32_t a, uint32_t b, int prefix)
{
    uint32_t mask = prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - prefix);
    return (a & mask) == (b & mask);
}

// Вправа 6 (★★). Приватна адреса? 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16.
bool is_private(uint32_t ip)
{
    return (ip & 0xFF000000u) == make_ip(10, 0, 0, 0) || (ip & 0xFFF00000u) == make_ip(172, 16, 0, 0) ||
           (ip & 0xFFFF0000u) == make_ip(192, 168, 0, 0);
}

// Вправа 7 (★★★). Маска -> префікс: 255.255.255.192 -> 26. Якщо одиниці йдуть НЕ суцільно
// зліва (наприклад 255.0.255.0) — це не маска, повернути -1.
int mask_to_prefix(uint32_t mask)
{
    int prefix = 0;
    while (prefix < 32 && (mask & (0x80000000u >> prefix)) != 0) {
        prefix++;
    }
    uint32_t expected = prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - prefix);
    return mask == expected ? prefix : -1;
}

int main(void)
{
    char text[16];
    ip_to_string(make_ip(192, 168, 10, 37), text);
    check(strcmp(text, "192.168.10.37") == 0, "1: 192.168.10.37");
    char zero[16];
    char full[16];
    ip_to_string(0, zero);
    ip_to_string(0xFFFFFFFFu, full);
    check(strcmp(zero, "0.0.0.0") == 0 && strcmp(full, "255.255.255.255") == 0, "1: 0.0.0.0 і 255.255.255.255");

    uint32_t ip = 0;
    check(parse_ip("10.20.0.5", &ip) && ip == make_ip(10, 20, 0, 5), "2: 10.20.0.5");
    uint32_t keep = 42;
    check(!parse_ip("192.168.1.256", &keep) && keep == 42, "2: 256 — помилка, out не змінено");
    check(!parse_ip("192.168.1", &keep) && !parse_ip("1.2.3.4.5", &keep), "2: 3 або 5 частин — помилка");
    check(!parse_ip("1.2..4", &keep) && !parse_ip("a.b.c.d", &keep) && !parse_ip("", &keep),
          "2: порожні частини і букви");

    int prefix = -1;
    check(parse_cidr("192.168.10.37/26", &ip, &prefix) && ip == make_ip(192, 168, 10, 37) && prefix == 26,
          "3: 192.168.10.37/26");
    check(parse_cidr("0.0.0.0/0", &ip, &prefix) && prefix == 0, "3: 0.0.0.0/0");
    check(!parse_cidr("10.0.0.1/33", &ip, &prefix) && !parse_cidr("10.0.0.1", &ip, &prefix) &&
              !parse_cidr("10.0.0.1/", &ip, &prefix) && !parse_cidr("10.0.0.1/x", &ip, &prefix),
          "3: /33, без префікса, порожній і нечисловий префікс — помилка");

    Subnet s = calc_subnet(make_ip(192, 168, 10, 37), 26);
    check(s.mask == make_ip(255, 255, 255, 192), "4: маска /26 = 255.255.255.192");
    check(s.network == make_ip(192, 168, 10, 0) && s.broadcast == make_ip(192, 168, 10, 63),
          "4: мережа .0, broadcast .63");
    check(s.first_host == make_ip(192, 168, 10, 1) && s.last_host == make_ip(192, 168, 10, 62) && s.hosts == 62,
          "4: хости .1 - .62, усього 62");
    Subnet big = calc_subnet(make_ip(10, 1, 2, 3), 8);
    check(big.network == make_ip(10, 0, 0, 0) && big.broadcast == make_ip(10, 255, 255, 255) &&
              big.hosts == 16777214,
          "4: 10.1.2.3/8");
    Subnet all = calc_subnet(make_ip(8, 8, 8, 8), 0);
    check(all.mask == 0 && all.network == 0 && all.hosts == 4294967294ull, "4: /0 без невизначеної поведінки");
    Subnet p2p = calc_subnet(make_ip(10, 0, 0, 1), 31);
    check(p2p.hosts == 2 && p2p.first_host == make_ip(10, 0, 0, 0) && p2p.last_host == make_ip(10, 0, 0, 1),
          "4: /31 — 2 адреси");
    Subnet one = calc_subnet(make_ip(10, 0, 0, 7), 32);
    check(one.hosts == 1 && one.first_host == make_ip(10, 0, 0, 7) && one.last_host == make_ip(10, 0, 0, 7),
          "4: /32 — 1 адреса");

    check(same_subnet(make_ip(192, 168, 10, 37), make_ip(192, 168, 10, 20), 26), "5: .37 і .20 у /26 — так");
    check(!same_subnet(make_ip(192, 168, 10, 37), make_ip(192, 168, 10, 70), 26), "5: .37 і .70 у /26 — ні");
    check(same_subnet(make_ip(192, 168, 10, 37), make_ip(192, 168, 10, 70), 24), "5: .37 і .70 у /24 — так");
    check(same_subnet(make_ip(1, 2, 3, 4), make_ip(200, 1, 1, 1), 0), "5: /0 — усе в одній мережі");

    check(is_private(make_ip(10, 20, 0, 5)) && is_private(make_ip(192, 168, 1, 1)), "6: 10.x і 192.168.x — приватні");
    check(is_private(make_ip(172, 16, 0, 1)) && is_private(make_ip(172, 31, 255, 254)), "6: 172.16-172.31 — приватні");
    check(!is_private(make_ip(172, 32, 0, 1)) && !is_private(make_ip(8, 8, 8, 8)),
          "6: 172.32.0.1 і 8.8.8.8 — публічні");

    check(mask_to_prefix(make_ip(255, 255, 255, 192)) == 26, "7: 255.255.255.192 -> 26");
    check(mask_to_prefix(0) == 0 && mask_to_prefix(0xFFFFFFFFu) == 32, "7: 0 -> 0, 255.255.255.255 -> 32");
    check(mask_to_prefix(make_ip(255, 0, 255, 0)) == -1, "7: 255.0.255.0 — не маска");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
