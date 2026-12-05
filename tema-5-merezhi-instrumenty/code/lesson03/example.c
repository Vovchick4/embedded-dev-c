// Урок 3. Підмережа "на пальцях": 192.168.10.37/26 у двійковому вигляді.
// Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

// IPv4-адреса — це просто 32-бітне число: 192.168.10.37 = (192 << 24) | (168 << 16) | (10 << 8) | 37
static uint32_t make_ip(unsigned a, unsigned b, unsigned c, unsigned d)
{
    return ((uint32_t)a << 24) | ((uint32_t)b << 16) | ((uint32_t)c << 8) | (uint32_t)d;
}

// Адреса текстом "a.b.c.d" у буфер out (щонайменше 16 байтів).
static void to_dotted(uint32_t ip, char out[16])
{
    snprintf(out, 16, "%u.%u.%u.%u", (unsigned)(ip >> 24), (unsigned)((ip >> 16) & 0xFF),
             (unsigned)((ip >> 8) & 0xFF), (unsigned)(ip & 0xFF));
}

// 32 біти групами по 8, через крапку: 35 символів + '\0'.
static void to_binary(uint32_t ip, char out[36])
{
    int pos = 0;
    for (int bit = 31; bit >= 0; bit--) {
        out[pos++] = ((ip >> bit) & 1u) ? '1' : '0';
        if (bit % 8 == 0 && bit > 0) {
            out[pos++] = '.';
        }
    }
    out[pos] = '\0';
}

static void row(const char *name, uint32_t ip)
{
    char binary[36];
    char dotted[16];
    to_binary(ip, binary);
    to_dotted(ip, dotted);
    printf("%s %s  %s\n", name, binary, dotted);
}

int main(void)
{
    const uint32_t ip = make_ip(192, 168, 10, 37);
    const int prefix = 26;
    // маска: prefix одиниць зліва. Для prefix = 0 зсув на 32 — невизначена поведінка, тому окремо.
    const uint32_t mask = prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - prefix);

    const uint32_t network = ip & mask;          // обнулити біти хоста
    const uint32_t broadcast = network | ~mask;  // усі біти хоста = 1
    const uint32_t hosts = (~mask) - 1;          // мінус адреса мережі і broadcast

    printf("Адреса 192.168.10.37/%d\n\n", prefix);
    row("адреса     ", ip);
    row("маска      ", mask);
    row("мережа  (&)", network);
    row("broadcast  ", broadcast);

    char first[16];
    char last[16];
    to_dotted(network + 1, first);
    to_dotted(broadcast - 1, last);
    printf("\nДіапазон хостів: %s - %s (%u адреси)\n\n", first, last, (unsigned)hosts);

    const uint32_t others[] = {make_ip(192, 168, 10, 20), make_ip(192, 168, 10, 70)};
    for (int i = 0; i < 2; i++) {
        char text[16];
        to_dotted(others[i], text);
        bool same = (others[i] & mask) == network;
        printf("%s%s\n", text, same ? " — та сама мережа: шлемо напряму" : " — інша мережа: шлемо через шлюз");
    }
    return 0;
}
